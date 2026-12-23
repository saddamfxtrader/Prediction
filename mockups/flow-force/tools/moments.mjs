/* The entries of May 2026 with what the prototype says at them and how they went on (the outcome is printed, not chosen by): out of these the pictures' moments were taken.   node tools/moments.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { kept, load, ROOT } from '../lib/candles.js';
const M5 = load('M5', 'work'), R = kept('work-rows'), win = new Map(); for (let k = 0; k < R.n; k++) if (R.ent[k]) win.set(M5.t[R.i[k]], R.win[k]);
const W = fs.readFileSync(path.join(ROOT, '.work/work-words.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((r) => r[0] >= Date.parse('2026-05-02T00:00Z')), iso = (t) => new Date(t + 300_000).toISOString().slice(5, 16), side = (d) => (d > 0 ? 'BUY ' : d < 0 ? 'SELL' : '    ');
console.log('entries (time of the close)'); for (const [j, r] of W.entries()) if (r[1] === 'entry') console.log(iso(r[0]), side(r[2]), `push ${r[4]} ${r[9]}`, `· dip ${r[5]} ${r[10]}`, `· back ${r[6]} ${r[12]} d${r[13]}`, `· went ${win.get(r[0]) > 0 ? 'on' : win.get(r[0]) < 0 ? 'back' : 'nowhere'}`, '· after', W.slice(j + 1, j + 10).map((x) => `${x[1][0]}${x[7]?.[0] ?? ''}`).join(' '));
const by = {}; for (const r of W) { const word = { none: r[3], cancelled: r[3], waiting: r[4], pullback: r[5], running: r[7], weak: r[7] }[r[1]]; if (word) (by[`${r[1]} ${side(r[2])} ${word}`] ??= []).push(iso(r[0])); } for (const [k, l] of Object.entries(by).sort()) console.log(k, l.length, l.filter((_, i) => i % Math.ceil(l.length / 6) === 0).join(' '));
