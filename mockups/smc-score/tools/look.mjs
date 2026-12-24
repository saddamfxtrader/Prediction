/* A quick look at the designs: node tools/look.mjs <fonts folder> <out.png> [design letters] [wide|tall] [css width] [scale] */
import { page, css } from './server.mjs';
const [, , fonts, out, letters = 'ABCDE', size = 'wide', cssW = '300', px = '640'] = process.argv, only = process.env.ONLY ?? '';
const html = `<!doctype html><meta charset="utf-8"><style>${css(+px * 2 + 80)}</style><body><script type="module">import { start, moments, foot, DESIGNS } from '/mockups/smc-score/lib/scene.js'; await start();
for (const d of ${JSON.stringify(letters)}) { const h = document.createElement('h2'); h.textContent = d + ' ' + DESIGNS[d].name; const g = document.createElement('div'); g.className = 'grid'; g.style.gridTemplateColumns = 'repeat(2,${px}px)'; document.body.append(h, g);
  for (const m of Object.values(moments)) { if (${JSON.stringify(only)} && !${JSON.stringify(only)}.split(',').includes(m.id)) continue; const el = document.createElement('div'), p = document.createElement('p'), cv = document.createElement('canvas'); p.className = 'of'; p.textContent = m.say; cv.style.width = '${px}px'; el.append(p, cv); g.append(el); const r = foot(cv, m, d, { size: '${size}', css: ${cssW}, lines: 2.6 }); p.textContent += '  six × ' + r.took.six.toFixed(2); } }
window.ready = true;</script>`;
const p = await page(html, { fonts, viewport: { width: +px * 2 + 80, height: 600 } }); await p.page.screenshot({ path: out, fullPage: true }); await p.close();
