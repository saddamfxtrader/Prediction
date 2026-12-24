import { load } from '../lib/data.mjs'; import { prepare, scoreAt, START, SLOTS } from '../lib/structureScore.js';
let t0 = performance.now(); const lap = (n) => { console.log(n, ((performance.now() - t0) / 1000).toFixed(2), 's'); t0 = performance.now(); };
const C = load(); lap('load'); console.log(C.M1.length, C.M5.length, C.M15.length);
const P = prepare(C, START); lap('prepare');
for (const s of SLOTS) console.log(s.id, P.W[s.id].toFixed(1), P.S[s.id].events.length, 'events', P.S[s.id].sweeps.length, 'sweeps');
let n = 0, sum = 0; for (let t = C.M5[3000].t; t < C.M5.at(-1).t; t += 300000) { const r = scoreAt(P, t); if (r.status === 'ok') { n++; sum += r.bull; } } lap(`score ${n}`); console.log('mean', sum / n);
const r = scoreAt(P, C.M5[100000].t, { detail: true }); console.log(JSON.stringify({ ...r, ledger: r.ledger.length })); console.table(r.ledger.filter((q) => q.v > 0.5).map((q) => ({ id: q.slot, side: q.side, type: q.type, st: q.state, base: +q.base.toFixed(1), q: +q.q.toFixed(2), m: q.m, u: q.u, c: +q.c.toFixed(2), d: +q.d.toFixed(2), n: q.n, age: q.age, dd: +(q.dedupe ?? 0).toFixed(2), fin: +q.final.toFixed(2), why: q.reasons.join(' ') })));
