/*
 * How far the pattern's colour (champagne) is from every colour already on the chart, with normal
 * colour vision and the three kinds of colour blindness (Machado, Oliveira & Fernandes 2009,
 * severity 1, in linear RGB), as CIE76 ΔE in Lab (about 2.3: just told apart; 10+: plainly different).
 *   node mockups/doubles/tools/colours.mjs [--write]   → data/colours.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const M = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const hex = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const sim = (h, m) => { const l = hex(h).map(lin); return M[m].map((r) => Math.min(1, Math.max(0, r[0] * l[0] + r[1] * l[1] + r[2] * l[2]))); };
function lab(l) { // linear RGB 0..1 → Lab (D65)
  const X = (0.4124 * l[0] + 0.3576 * l[1] + 0.1805 * l[2]) / 0.95047, Y = 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2], Z = (0.0193 * l[0] + 0.1192 * l[1] + 0.9505 * l[2]) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}
const dE = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]));
export const LAYERS = { 'বুলিশ (সবুজ)': '#22c58b', 'বেয়ারিশ (লাল)': '#ff5367', 'Range (নীল)': '#5b9dff', 'POC (অ্যাম্বার)': '#f5b83d', 'Key Level (বেগুনি)': '#b48cff', 'Micro-Trendline (অ্যাকোয়া)': '#3ee0cf', 'ধূসর (na)': '#8a93a6', 'লেখা': '#eef1f7', 'VOL (সাদা)': '#ffffff' };
export const MINE = '#eedd88';
const table = {};
for (const [k, c] of Object.entries(LAYERS)) table[k] = Object.fromEntries(Object.keys(M).map((m) => [m, Math.round(dE(lab(sim(MINE, m)), lab(sim(c, m))))]));
const min = Object.fromEntries(Object.keys(M).map((m) => { const [k, v] = Object.entries(table).sort((a, b) => a[1][m] - b[1][m])[0]; return [m, { layer: k, dE: v[m] }]; }));
const out = { colour: MINE, table, min, note: 'CIE76 ΔE in Lab; Machado 2009 severity 1 simulation' };
console.log(JSON.stringify(out, null, 1));
if (process.argv.includes('--write')) fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/colours.json'), JSON.stringify(out, null, 1));
