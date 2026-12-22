/*
 * The recommended line next to the present engine, measured in every way data/plan.json names, on Validation (and the
 * whole for the small counts); its number's meaning, its phases, CHoCH against it, all three together.
 * node …/chosen.mjs M5 → data/chosen-M5.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { bench, SIZE, DEPTHS } from '../lib/research.js';
import { CHOSEN, chosen } from '../lib/chosen.js';
import { engineNets } from '../lib/engine.js';
import { ROOT, load, trendless } from '../lib/candles.js';
import { atrRef, runs } from '../lib/truth.js';
import { tools } from '../lib/evidence.js';
import * as E from '../lib/evidence.js';
import * as F from '../lib/filters.js';
import { sides, table, match, read } from '../lib/line.js';
import { counts, shares, timing, stability, after, randomSides, boot, pct } from '../lib/score.js';
const tf = process.argv[2], S = bench(tf), { k, ref } = S, V = S.P.val, A = S.P.all, out = { tf, spread: {} }, nets = await engineNets(tf), noise = await engineNets(tf, 7);
const st = F.structures(k, ref), twin = trendless(load(tf), 7), tref = atrRef(twin), N = tools(twin, tref), mean = (a) => (a.length ? +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(2) : null), med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const all = {}, old = {}, nm = {};
DEPTHS.forEach((d, j) => { all[d] = chosen(S, d); const v = new Float64Array(k.n); for (let i = 0; i < v.length; i++) v[i] = nets[3 * i + j] === -128 ? 0 : nets[3 * i + j]; old[d] = sides(v, 15); nm[d] = v; });
const full = (side, d, P) => { const t = S.truth[d], q = table(side, t, P), T = timing(side, S.trends[d], k, P); return { ...read(q), second: +match(table(side, S.truthB[d], P)).toFixed(1), ...shares(counts(side, t, P)), ...T, ...stability(side, P) }; };
for (const d of DEPTHS) {
  const j = DEPTHS.indexOf(d), { v, side } = all[d], L = SIZE[d], o = (out[d] = {}), sd = S.spreadOf((T) => E.ema(T, CHOSEN[d].n)); out.spread[d] = +sd.toFixed(4); (out.spreadExact ??= {})[d] = sd;
  o.new = full(side, d, V); o.old = full(old[d], d, V); o.random = read(table(randomSides(side), S.truth[d], V));
  o.ci = { right: boot(k, V, (r) => { const c = counts(side, S.truth[d], r); return [c.right, c.right + c.wrong + c.blind]; }), wrong: boot(k, V, (r) => { const c = counts(side, S.truth[d], r); return [c.wrong, c.right + c.wrong + c.blind]; }), false: boot(k, V, (r) => { const c = counts(side, S.truth[d], r); return [c.fake, c.fake + c.flat]; }) };
  // without a trend: the same line on candles mirrored at random
  { const x = E.ema(N, CHOSEN[d].n), z = sides(x.map((q) => q / sd), CHOSEN[d].on, CHOSEN[d].off), w = new Float64Array(twin.n); for (let i = 0; i < w.length; i++) w[i] = noise[3 * i + j] === -128 ? 0 : noise[3 * i + j]; o.noise = { sidedReal: stability(side, A).sided, sidedNoise: stability(z, A).sided, startsReal: stability(side, A).per100, startsNoise: stability(z, A).per100, oldReal: stability(old[d], A).sided, oldNoise: stability(sides(w, 15), A).sided };
    // the number's meaning: how often candles without a trend show less
    const s = Float64Array.from(x.subarray(1000), (q) => Math.abs(q / sd)).sort(); o.cdf = [0.3, 0.6, 1, 1.5, 2, 2.5, 3].map((q) => { let a = 0, b = s.length; while (a < b) { const m = (a + b) >> 1; if (s[m] < q) a = m + 1; else b = m; } return +((100 * a) / s.length).toFixed(1); }); }
  // quiet and wild, rising and falling
  { const part = (use) => shares(counts(side, S.truth[d], V, use)), big = new Uint8Array(k.n), atr = F.contraction(S.T, 50), x = []; for (const [a, b] of V) for (let i = a; i < b; i += 5) x.push(atr[i]); x.sort((p, q) => p - q); const lo = x[Math.floor(x.length / 3)], hi = x[Math.floor((2 * x.length) / 3)]; const f = (t) => { const u = big.slice(); for (let i = 0; i < k.n; i++) u[i] = t(i) ? 1 : 0; return u; };
    o.apart = { quiet: part(f((i) => atr[i] <= lo)), wild: part(f((i) => atr[i] >= hi)), rising: part(f((i) => S.truth[d][i] >= 0)), falling: part(f((i) => S.truth[d][i] <= 0)) }; }
  // what the number says: true side of the candles in each step of it
  const steps = [0, 0.3, 0.6, 1, 1.5, 2, 2.5, 3, 99]; o.meaning = steps.slice(0, -1).map((from, q) => { let r = 0, w = 0, f = 0; for (const [a, b] of V) for (let i = a; i < b; i++) { const x = Math.abs(v[i]); if (x < from || x >= steps[q + 1]) continue; const t = S.truth[d][i] * Math.sign(v[i]); if (t > 0) r++; else if (t < 0) w++; else f++; } const n = r + w + f; return { from, right: pct(r, n), wrong: pct(w, n), flat: pct(f, n), share: pct(n, V[0][1] - V[0][0]) }; });
  // the side against the structure: who is right
  o.structure = {}; for (const w of ['I', 'E']) { const c = { with: [0, 0, 0], against: [0, 0, 0], none: [0, 0, 0] }; for (const [a, b] of V) for (let i = a; i < b; i++) { if (!side[i]) continue; const t = S.truth[d][i] * side[i], x = st[w].dir[i] * side[i]; (x > 0 ? c.with : x < 0 ? c.against : c.none)[t > 0 ? 0 : t < 0 ? 1 : 2]++; } const f = (x) => { const n = x[0] + x[1] + x[2]; return { right: pct(x[0], n), wrong: pct(x[1], n), flat: pct(x[2], n), n }; };
    const first = []; for (const r of S.trends[d]) { if (!(r.from >= V[0][0] && r.to < V[0][1])) continue; let i = r.from; while (i <= r.to && side[i] !== r.dir) i++; let q = r.from; while (q <= r.to && st[w].dir[q] !== r.dir) q++; if (i <= r.to && q <= r.to && st[w].dir[r.from - 1] !== r.dir) first.push(q - i); }
    // the same against the line's number: does it say more at the same number?
    const at = [0.6, 1, 1.5, 2].map((from, z, list) => { const to = list[z + 1] ?? 99, c2 = [[0, 0], [0, 0]]; for (const [a, b] of V) for (let i = a; i < b; i++) { const x = side[i] * v[i]; if (!side[i] || x < from || x >= to || !st[w].dir[i]) continue; const y = st[w].dir[i] === side[i] ? 0 : 1; c2[y][1]++; if (S.truth[d][i] === side[i]) c2[y][0]++; } return { from, with: pct(...c2[0]), against: pct(...c2[1]) }; });
    o.structure[w] = { with: f(c.with), against: f(c.against), lineFirst: pct(first.filter((x) => x > 0).length, first.length), structureFirst: pct(first.filter((x) => x < 0).length, first.length), lead: med(first), at }; }
  // phases: about to start (the number half way, no side yet) and about to end (fallen to a part of its peak)
  { const on = CHOSEN[d].on, start = runs(side, V[0][0], V[0][1]), w = Math.max(2, Math.round(L / 6)), F_ = [];
    for (const half of [0.5, 0.75]) { let said = 0, came = 0, starts = 0, told = 0; const lead = []; let from = -1;
      for (let i = V[0][0] + 1; i < V[0][1]; i++) { if (side[i] && side[i] !== side[i - 1] && !side[i - 1]) { starts++; if (from >= 0) { told++; lead.push(i - from); } }
        if (side[i]) { from = -1; continue; } const s = Math.sign(v[i]), up = Math.abs(v[i]) >= half * on && s * (v[i] - v[i - 1]) > 0; if (up && from < 0) { from = i; said++; let q = i + 1; while (q < k.n && q <= i + w && !side[q]) q++; if (q <= i + w && side[q] === s) came++; } else if (Math.abs(v[i]) < half * on * 0.6) from = -1; }
      F_.push({ half, within: w, said, came: pct(came, said), told: pct(told, starts), lead: med(lead) }); }
    const G = []; for (const part of [0.35, 0.5, 0.65]) { let said = 0, came = 0, told = 0; const lead = []; for (const r of start) { let peak = 0, at = -1; for (let i = r.from; i <= r.to; i++) { const x = r.dir * v[i]; if (x > peak) { peak = x; at = -1; } else if (at < 0 && x < part * peak) { at = i; said++; if (r.to - i < w) came++; } } if (at >= 0) { told++; lead.push(r.to + 1 - at); } } G.push({ part, within: w, perSide: +(said / start.length).toFixed(2), came: pct(came, said), told: pct(told, start.length), lead: med(lead) }); }
    const ends = { same: 0, other: 0, straight: 0, stays: 0 }; start.forEach((r, q) => { const x = start[q + 1]; if (!x) return; if (x.from === r.to + 1) ends.straight++; else if (x.from - r.to > L / 2) ends.stays++; else if (x.dir === r.dir) ends.same++; else ends.other++; }); const n = start.length - 1; o.phases = { forming: F_, weakening: G, afterEnd: Object.fromEntries(Object.entries(ends).map(([x, y]) => [x, pct(y, n)])) }; }
  o.after = after(side, k, ref, L, V);
}
// all three together: Main's way (▲ folded), what the smaller two do
{ const C = {}; for (const [a, b] of V) for (let i = a; i < b; i++) { const s = all.main.side[i]; if (!s) { (C['Main ─'] ??= []).push(i); continue; } const x = all.middle.side[i] * s, y = all.micro.side[i] * s, g = (q) => (q > 0 ? '▲' : q < 0 ? '▼' : '─'); (C[`${g(y)}${g(x)}▲`] ??= []).push(i); }
  const n = V[0][1] - V[0][0], endsIn = new Int32Array(k.n); for (let i = k.n - 2; i >= 0; i--) endsIn[i] = all.main.side[i + 1] === all.main.side[i] ? endsIn[i + 1] + 1 : 1;
  out.together = Object.entries(C).map(([id, L]) => ({ id, share: pct(L.length, n), ...(id === 'Main ─' ? {} : { mainRight: pct(L.filter((i) => S.truth.main[i] === all.main.side[i]).length, L.length), mainWrong: pct(L.filter((i) => S.truth.main[i] === -all.main.side[i]).length, L.length), middleRight: pct(L.filter((i) => S.truth.middle[i] === all.main.side[i]).length, L.length), endsSoon: pct(L.filter((i) => endsIn[i] <= 13).length, L.length) }) })).sort((x, y) => y.share - x.share); }
// apart: how long a side lasts against the next smaller one
out.lasts = Object.fromEntries(['new', 'old'].map((w) => [w, DEPTHS.map((d) => { const R = runs(w === 'new' ? all[d].side : old[d], V[0][0], V[0][1]); return { median: med(R.map((r) => r.to - r.from + 1)), mean: mean(R.map((r) => r.to - r.from + 1)) }; })]));
// inside a true Main trend that Main's line has caught: does it hold while Micro and Middle turn?
{ let n = 0, mi = 0, md = 0, ma = 0; for (const r of S.trends.main) { if (!(r.from >= V[0][0] && r.to < V[0][1])) continue; let i = r.from; while (i <= r.to && all.main.side[i] !== r.dir) i++; if (i > r.to) continue; n++; let a = 0, b = 0, c = 0; for (; i <= r.to; i++) { if (all.micro.side[i] === -r.dir) a = 1; if (all.middle.side[i] === -r.dir) b = 1; if (all.main.side[i] === -r.dir) c = 1; } mi += a; md += b; ma += c; } out.pullback = { trends: n, micro: pct(mi, n), middle: pct(md, n), main: pct(ma, n) }; }
// the ladder: Weak under 0.6, Strong from 1 on (Main: only with no I CHoCH against it); how true each step is, and how often one is skipped
{ const step = (d, i) => { const s = all[d].side[i], x = s * all[d].v[i]; return !s ? 0 : s * (x < 0.6 ? 1 : x < 1 || (d === 'main' && st.I.dir[i] === -s) ? 2 : 3); };
  out.ladder = Object.fromEntries(DEPTHS.map((d) => { const c = [0, 1, 2, 3].map(() => [0, 0, 0]); let moves = 0, one = 0, fast = 0; for (const [a, b] of V) for (let i = a; i < b; i++) { const x = step(d, i), y = step(d, i - 1), t = S.truth[d][i] * Math.sign(x || 1); c[Math.abs(x)][t > 0 ? 0 : t < 0 ? 1 : 2]++; if (x !== y) { moves++; if (Math.abs(x - y) === 1) one++; if (x * y < 0) fast++; } } const f = (x) => { const n = x[0] + x[1] + x[2]; return { right: pct(x[0], n), wrong: pct(x[1], n), flat: pct(x[2], n), share: pct(n, V[0][1] - V[0][0]) }; }; return [d, { weak: f(c[1]), plain: f(c[2]), strong: f(c[3]), none: pct(c[0][0] + c[0][1] + c[0][2], V[0][1] - V[0][0]), moves: +((100 * moves) / (V[0][1] - V[0][0])).toFixed(1), oneStep: pct(one, moves), sideToSide: pct(fast, moves), sideToSidePer100: +((100 * fast) / (V[0][1] - V[0][0])).toFixed(2) }]; })); }
// reload: only the last 1000 candles known, against the whole history; the newest 500 compared
{ const cut = (x, a, b) => x.slice(a, b), D = Object.fromEntries(DEPTHS.map((d) => [d, 0])); let n = 0; const age = { shown: 0, longer: 0 }; for (let q = 0; q < 60; q++) { const b = V[0][0] + 2000 + Math.floor((q * (V[0][1] - V[0][0] - 2000)) / 60), a = b - 1000, y = { n: 1000, t: cut(k.t, a, b), o: cut(k.o, a, b), h: cut(k.h, a, b), l: cut(k.l, a, b), c: cut(k.c, a, b) }, yr = atrRef(y), Y = tools(y, yr); n += 500; for (const d of DEPTHS) { const z = E.ema(Y, CHOSEN[d].n), s = sides(z.map((x) => x / out.spreadExact[d]), CHOSEN[d].on, CHOSEN[d].off); for (let i = 500; i < 1000; i++) if (s[i] !== all[d].side[a + i]) D[d]++; } } out.reload = { candles: n, different: D }; delete out.spreadExact; void age; }
fs.writeFileSync(path.join(ROOT, `data/chosen-${tf}.json`), JSON.stringify(out)); console.log(tf, 'done');
