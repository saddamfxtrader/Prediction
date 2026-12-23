/* The candles of the pictures (sim.js's columns: t o h l c v n bv), out of this work's own: May 2026 with what the engines need before it → .work/pictures.json (never committed).   node tools/pictures-data.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { load, ROOT } from '../lib/candles.js';
const out = {}; for (const [id, from] of [['M1', '2026-05-01'], ['M5', '2026-04-20'], ['M15', '2026-04-01']]) { const k = load(id, 'work'), t0 = Date.parse(`${from}T00:00Z`); out[id] = []; for (let i = 0; i < k.n; i++) if (k.t[i] >= t0) out[id].push([k.t[i], k.o[i], k.h[i], k.l[i], k.c[i], k.v[i], k.cnt[i], k.bv[i]]); console.log(id, out[id].length); }
fs.writeFileSync(path.join(ROOT, '.work/pictures.json'), JSON.stringify(out));
