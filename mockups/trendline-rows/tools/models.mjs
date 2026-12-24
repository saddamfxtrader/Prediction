/* The pictures' models: every moment of data/moments.json as the app would show it (lib/market.mjs), with the rows' values → $ROWS_DATA/models.json (not in git).   node tools/models.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, DATA, modelAt, structuresAt, secondsAt } from '../lib/market.mjs';
import { TrendlineRowFeed } from '../lib/rowFeed.js';
const out = {};
for (const m of JSON.parse(fs.readFileSync(path.join(ROOT, 'data/moments.json')))) {
  const now = Date.parse(m.at), opt = { missing: m.missing };
  // the feed runs from a minute before, as in the app (its last reading holds a live mark at the edge)
  const feed = new TrendlineRowFeed(); let rows = null; for (let t = now - 60_000; t <= now; t += 1000) { Object.assign(feed, { structures: structuresAt(t, 2000, m.missing), seconds: secondsAt(t) }); rows = feed.value({ now: t }); }
  out[m.id] = { ...m, model: modelAt(now, opt), board: modelAt(now, { ...opt, board: true }), rows };
  console.log(m.id.padEnd(11), ['M1', 'M15'].map((id) => `${id}: ${rows[id] ? rows[id].lines.map((L) => `${L.d > 0 ? 'S' : 'R'} ${L.st}${L.st === 'broken' ? (L.sure ? '+' : '?') : ''} n${L.n} ${L.x}${L.live ? ` [${L.live}]` : ''}${L.fails ? ` f${L.fails}` : ''}`).join(' | ') || '-' : 'NA'}`).join('   '));
}
fs.writeFileSync(path.join(DATA, 'models.json'), JSON.stringify(out));
