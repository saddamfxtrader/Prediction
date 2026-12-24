/* node research/tools/audit.mjs [START|FINAL]: Q, states and rules on tune + validate of real BTCUSDT → research/data/audit-<cfg>.json */
import fs from 'node:fs';
import { split } from '../lib/pool.mjs'; import { SLOTS } from '../lib/structureScore.js'; import { PERIODS } from '../lib/periods.mjs';
const cfgName = process.argv[2] ?? 'START', rs = await split(new URL('../lib/auditJob.mjs', import.meta.url).href, { cfgName }, PERIODS.seen);
const cat = (f) => { const l = rs.map(f), o = new Float32Array(l.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of l) { o.set(x, i); i += x.length; } return o.sort(); }, q = (a, p) => +a[Math.min(a.length - 1, Math.floor(p * a.length))].toFixed(3);
const sumO = (f) => rs.map(f).reduce((a, x) => { for (const [k, v] of Object.entries(x ?? {})) a[k] = (a[k] ?? 0) + v; return a; }, {}), pc = (a, b) => +((100 * a) / b).toFixed(1);
const out = { cfg: cfgName, slots: {} };
for (const { id } of SLOTS) {
  const g = (k) => rs.reduce((a, r) => a + r.slots[id][k], 0), n = g('n'), ever = sumO((r) => r.slots[id].ever), live = sumO((r) => r.live[id]), tot = Object.values(live).reduce((a, b) => a + b, 0), Q = cat((r) => r.slots[id].Q), hh = rs.reduce((a, r) => a.map((x, i) => x + r.slots[id].hh[i]), [0, 0, 0]), chop = cat((r) => r.chop[id]);
  out.slots[id] = { n, Q: [0.1, 0.25, 0.5, 0.75, 0.9].map((p) => q(Q, p)), bodyMed: q(cat((r) => r.slots[id].body), 0.5), penMed: q(cat((r) => r.slots[id].pen), 0.5), clvMed: q(cat((r) => r.slots[id].clv), 0.5), choch: pc(g('choch'), n), sure: pc(g('sure'), g('choch')), quick: pc(g('quick'), g('choch')), mss: pc(g('mss'), g('choch')), prot: pc(g('prot'), g('nProt')), thin: pc(g('thin'), n), multi: pc(g('multi'), n), eq: pc(g('eq'), n), spike: pc(g('spike'), n), hh: hh.map((x) => pc(x, n)),
    pow: [0.25, 0.5, 0.75].map((p) => q(cat((r) => r.slots[id].pow), p)), swingAge: [0.25, 0.5, 0.75].map((p) => q(cat((r) => r.slots[id].age), p)), gapMed: q(cat((r) => r.slots[id].gap), 0.5),
    ever: Object.fromEntries(Object.entries(ever).map(([k, v]) => [k, pc(v, n)])), failed: pc(ever.EITHER ?? 0, n), live: Object.fromEntries(Object.entries(live).map(([k, v]) => [k, pc(v, tot)])), noBos40: pc(chop.length - chop.findIndex((x) => x > 40), chop.length), noBos: [0.5, 0.75, 0.9].map((p) => q(chop, p)) };
}
const items = rs.reduce((a, r) => a + r.items, 0); out.rules = Object.fromEntries(Object.entries(sumO((r) => r.rules)).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, pc(v, items)]));
const j = cat((r) => r.jumps), m = cat((r) => r.m1), s = cat((r) => r.str), b = cat((r) => r.bull);
out.jump5 = { median: q(j, 0.5), p95: q(j, 0.95), p99: q(j, 0.99), max: q(j, 1), over12: pc(j.length - j.findIndex((x) => x > 12), j.length), over25: j.length - j.findIndex((x) => x > 25) }; out.m1Effect = { median: q(m, 0.5), p95: q(m, 0.95), max: q(m, 1), over15: pc(m.findIndex((x) => x > 15) < 0 ? 0 : m.length - m.findIndex((x) => x > 15), m.length) };
out.strength = [0.05, 0.33, 0.5, 0.67, 0.95].map((p) => q(s, p)); out.bull = [0, 0.05, 0.25, 0.5, 0.75, 0.95, 1].map((p) => q(b, p));
fs.writeFileSync(new URL(`../data/audit-${cfgName}.json`, import.meta.url), JSON.stringify(out, null, 1));
for (const [id, x] of Object.entries(out.slots)) console.log(id, JSON.stringify(x)); delete out.slots; console.log(JSON.stringify(out));
