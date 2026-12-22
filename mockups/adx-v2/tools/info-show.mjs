import { kept, DEPTHS, TFS } from '../lib/research.js';
for (const d of DEPTHS) { const R = TFS.map((tf) => kept('info', tf, d)); console.log(`== ${d}: the number alone explains ${R.map((r) => r.base.map((x) => x.toFixed(1)).join(' / ')).join(' · ')} %`);
  const ids = [...new Set(R.flatMap((r) => r.rows.map((x) => x.id)))].map((id) => { const x = R.map((r) => r.rows.find((q) => q.id === id)), g = x.filter(Boolean).map((q) => q.gain); return { id, layer: x.find(Boolean).layer, x, m: g.reduce((s, q) => s + q, 0) / g.length }; });
  for (const o of ids.sort((p, q) => (p.layer < q.layer ? -1 : p.layer > q.layer ? 1 : q.m - p.m))) console.log(o.layer.padEnd(5), o.id.padEnd(44), o.x.map((q) => (q ? `${q.gain.toFixed(1)} / ${q.second.toFixed(1)}` : '–').padEnd(13)).join(' '), ' r', o.x.map((q) => q?.corr ?? '–').join(' '));
}
