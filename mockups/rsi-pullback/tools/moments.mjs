/* Real moments for the pictures, from mockups/doubles/data/candles.json (Dec 2026, no result measured on it): per state and direction the closes that show it. node moments.mjs [../trendlines/data/candles.json] */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../lib/candles.js';
import { pullbackHistory, shownAt } from '../lib/engine.js';
const data = JSON.parse(fs.readFileSync(path.join(ROOT, process.argv[2] ?? '../doubles/data/candles.json'))), bar = ([t, o, h, l, c]) => ({ t, o, h, l, c }), m5 = data.M5.map(bar), m15 = data.M15.map(bar);
const R = pullbackHistory(m5, m15), iso = (t) => new Date(t).toISOString().slice(5, 16), by = {};
console.log('M5', m5.length, iso(m5[0].t), iso(m5.at(-1).t), 'M15', m15.length, iso(m15[0].t), 'M1', data.M1.length, iso(data.M1[0][0]));
for (let i = 999; i < R.length - 1; i++) { const s = shownAt(R, i), k = `${s.state} ${s.dir > 0 ? 'BUY' : s.dir < 0 ? 'SELL' : ''}`; (by[k] ??= []).push(`${iso(s.t)}${s.ago ? `+${s.ago}` : ''} d${s.depth.toFixed(1)} p${(s.push ?? 0).toFixed(2)} r${s.r7.toFixed(0)}${s.reason ? ' ' + s.reason : ''}`); }
for (const [k, l] of Object.entries(by)) console.log(k, l.length, '\n   ', (k.startsWith('PULL') ? l.filter((x) => Number(x.split(' p')[1].split(' ')[0]) >= 1.6) : l).slice(0, k.startsWith('NONE') ? 4 : 22).join(' | '));
