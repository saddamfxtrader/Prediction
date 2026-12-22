/*
 * The card's one answer (BULL SIDE ONLY, BEAR SIDE ONLY or WAIT) from the states of M1, M5 and M15: every rule tried, read at every
 * M1 close with the newest candle of M5 and M15 closed by then. node …/card.mjs → data/card.json (needs tools/phases.mjs run)
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, MS, TFS, VAL } from '../lib/candles.js';
import { setup } from '../lib/setup.js';
import { engineNets } from '../lib/engine.js';
import { median } from '../lib/truth.js';
import { trendReading } from '../../../src/analyzers/trend.js';
const S = Object.fromEntries(TFS.map((t) => [t, setup(t)])), X = Object.fromEntries(TFS.map((t) => { const z = fs.readFileSync(path.join(ROOT, `.data/state-${t}.i8`)); return [t, new Int8Array(z.buffer, z.byteOffset, z.length)]; })), N = Object.fromEntries(await Promise.all(TFS.map(async (t) => [t, await engineNets(t)])));
const k = S.M1.k, n = k.n, at = { M1: Int32Array.from({ length: n }, (_, i) => i) };
for (const t of ['M5', 'M15']) { const o = S[t].k, a = new Int32Array(n); let j = -1; for (let i = 0; i < n; i++) { while (j + 1 < o.n && o.t[j + 1] + MS[t] <= k.t[i] + 60_000) j++; a[i] = j; } at[t] = a; }
const D = { micro: 0, middle: 1, main: 2 }, get = (t, d, c) => (i) => X[t][12 * at[t][i] + 4 * D[d] + c];
const s15 = get('M15', 'main', 0), m15 = get('M15', 'middle', 0), s5 = get('M5', 'main', 0), m5 = get('M5', 'middle', 0), c5 = get('M5', 'micro', 0), s1 = get('M1', 'main', 0), m1 = get('M1', 'middle', 0), p5 = get('M5', 'main', 2), p15 = get('M15', 'main', 2), l5 = get('M5', 'main', 1), l15 = get('M15', 'main', 1);
const ending5 = (i) => Math.abs(p5(i)) === 7, ending15 = (i) => Math.abs(p15(i)) === 7;
/** A rule: the side it says at i (stateless), or with { hold }: once said, kept for as long as hold(i, side). */
const both = (i) => (s5(i) && s5(i) === s15(i) ? s5(i) : 0), lead5 = (i) => (s5(i) && s15(i) !== -s5(i) ? s5(i) : 0), lead15 = (i) => (s15(i) && s5(i) !== -s15(i) ? s15(i) : 0), near = (i) => (s5(i) && m15(i) === s5(i) ? s5(i) : 0);
const but = (f, no) => (i) => { const s = f(i); return s && !no(i, s) ? s : 0; };
const deep = (i, s) => m5(i) === -s && c5(i) === -s, sum = (lim) => (i) => { const q = 3 * s15(i) + 3 * s5(i) + 2 * m15(i) + 2 * m5(i) + s1(i); return Math.abs(q) >= lim ? Math.sign(q) : 0; };
const rules = {
  'M5 Main alone': { f: s5 }, 'M15 Main alone': { f: s15 },
  'M5 Main = M15 Main': { f: both }, 'M5 Main, M15 Main not against': { f: lead5 }, 'M15 Main, M5 Main not against': { f: lead15 }, 'M5 Main = M15 Middle': { f: near },
  'M5 Main = M15 Main, M5 Main not ending': { f: but(both, ending5) }, 'M5 Main = M15 Main, neither ending': { f: but(both, (i) => ending5(i) || ending15(i)) },
  'M5 Main, M15 Main not against, not ending': { f: but(lead5, ending5) }, 'M5 Main, M15 Main not against, not ending, no deep pullback': { f: but(lead5, (i, s) => ending5(i) || deep(i, s)) },
  'M5 Main, M15 Main not against, M5 Main not ending, M5 Middle not against': { f: but(lead5, (i, s) => ending5(i) || m5(i) === -s) },
  'M5 Main, M15 Main not against, M5 Middle not against': { f: but(lead5, (i, s) => m5(i) === -s) },
  'M5 Main, M15 Main and Middle not against, not ending': { f: but(lead5, (i, s) => ending5(i) || m15(i) === -s) }, 'M5 Main, M15 Main and Middle not against, not ending, M5 Middle not against': { f: but(lead5, (i, s) => ending5(i) || m15(i) === -s || m5(i) === -s) },
  'M5 Main = M15 Main or Middle, none against, not ending': { f: but(lead5, (i, s) => ending5(i) || m15(i) === -s || (s15(i) !== s && m15(i) !== s)) },
  'M5 Main = M15 Middle, M15 Main not against, not ending': { f: but(near, (i, s) => ending5(i) || s15(i) === -s) }, 'M5 Main = M15 Middle, M15 Main not against, not ending, no deep pullback': { f: but(near, (i, s) => ending5(i) || s15(i) === -s || deep(i, s)) },
  'M5 Main, M15 Main and Middle and M1 Main not against, not ending': { f: but(lead5, (i, s) => ending5(i) || m15(i) === -s || s1(i) === -s) },
  'M5 Main plain or Strong, M15 not against': { f: but(lead5, (i, s) => Math.abs(l5(i)) < 2 || m15(i) === -s) }, 'M5 and M15 Main plain or Strong': { f: but(both, (i) => Math.abs(l5(i)) < 2 || Math.abs(l15(i)) < 2) },
  'weights, 5 of 11': { f: sum(5) }, 'weights, 6 of 11': { f: sum(6) }, 'weights, 7 of 11': { f: sum(7) }, 'weights, 8 of 11': { f: sum(8) },
};
// begun by a strict rule, kept by a looser one
const strict = { near: but(near, (i, s) => ending5(i) || s15(i) === -s), both: but(both, ending5), lead: but(lead5, (i, s) => ending5(i) || m15(i) === -s), plain: but(lead5, (i, s) => Math.abs(l5(i)) < 2 || m15(i) === -s) };
const loose = { 'M5 Main still on, M15 Main not against': (i, s) => s5(i) === s && s15(i) !== -s, 'M5 Main still on, M15 Main and Middle not against': (i, s) => s5(i) === s && s15(i) !== -s && m15(i) !== -s, 'M5 Main on and not ending, M15 Main not against': (i, s) => s5(i) === s && !ending5(i) && s15(i) !== -s };
const names = { near: 'M5 Main = M15 Middle, M15 Main not against, not ending', both: 'M5 Main = M15 Main, M5 Main not ending', lead: 'M5 Main, M15 Main and Middle not against, not ending', plain: 'M5 Main plain or Strong, M15 not against' };
for (const a in strict) for (const b in loose) rules[`${names[a]}; kept while ${b}`] = { f: strict[a], hold: loose[b] };
// a side is said again only once Main has its strength back (start, rising or steady), and kept until a reason to wait comes
const well = (i) => { const f = Math.abs(p5(i)); return f >= 3 && f <= 5; }, fresh = but(lead5, (i) => !well(i)), go = (i, s) => s5(i) === s && !ending5(i) && s15(i) !== -s;
Object.assign(rules, {
  'M5 Main well, M15 Main not against, no deep pullback; kept while not ending, no deep pullback': { f: but(fresh, deep), hold: (i, s) => go(i, s) && !deep(i, s) },
  'M5 Main well, M15 Main not against, no deep pullback; kept while not ending': { f: but(fresh, deep), hold: go },
  'M5 Main well, M15 Main not against, M5 Middle not against; kept while not ending, no deep pullback': { f: but(fresh, (i, s) => m5(i) === -s), hold: (i, s) => go(i, s) && !deep(i, s) },
  'M5 Main well, M15 Main not against, M5 Middle not against; kept while not ending, M5 Middle not against': { f: but(fresh, (i, s) => m5(i) === -s), hold: (i, s) => go(i, s) && m5(i) !== -s },
  'M5 Main well, M15 Main and Middle not against, no deep pullback; kept while not ending, no deep pullback': { f: but(fresh, (i, s) => deep(i, s) || m15(i) === -s), hold: (i, s) => go(i, s) && !deep(i, s) },
  'M5 Main well, M15 Main not against, with M5 Middle; kept while not ending, no deep pullback': { f: but(fresh, (i, s) => m5(i) !== s), hold: (i, s) => go(i, s) && !deep(i, s) },
});
const old = (t) => { const z = N[t], dir = new Int8Array(z.length / 3), one = (v) => (v === -128 ? null : { bull: Math.max(0, v), bear: Math.max(0, -v) }); for (let i = 0; i < dir.length; i++) dir[i] = trendReading({ micro: one(z[3 * i]), middle: one(z[3 * i + 1]), main: one(z[3 * i + 2]) })?.dir ?? 0; return (i) => dir[at[t][i]]; };
const o1 = old('M1'), o5 = old('M5'), o15 = old('M15');
rules["present card: two of three readings , none against"] = { f: (i) => { const q = o1(i) + o5(i) + o15(i); return Math.abs(q) >= 2 ? Math.sign(q) : 0; } };
rules['present card: all three readings'] = { f: (i) => { const q = o1(i) + o5(i) + o15(i); return Math.abs(q) === 3 ? Math.sign(q) : 0; } };

const T5 = S.M5.truth.main, T15 = S.M15.truth.main, v0 = k.t.findIndex((t) => t >= VAL), start = 15 * 1000, W = 15 * 110, parts = { train: [start, v0], val: [v0 + start, n - W] };
export function line({ f, hold }) { const o = new Int8Array(n); let s = 0; for (let i = start - 1; i < n; i++) { const q = f(i); s = q || (hold && s && hold(i, s) ? s : 0); o[i] = s; } return o; }
function score(o, [a, b]) {
  const c = { on: 0, r5: 0, w5: 0, r15: 0, w15: 0, t5: 0, got: 0 }, last = [], waits = []; let from = a, ch = 0;
  for (let i = a; i < b; i++) {
    const s = o[i], x = T5[at.M5[i]], y = T15[at.M15[i]];
    if (x) { c.t5++; if (s === x) c.got++; }
    if (s) { c.on++; if (x === s) c.r5++; else if (x === -s) c.w5++; if (y === s) c.r15++; else if (y === -s) c.w15++; }
    if (i > a && s !== o[i - 1]) { ch++; (o[i - 1] ? last : waits).push(i - from); from = i; }
  }
  const p = (x, y) => +((100 * x) / y).toFixed(1);
  return { wait: p(b - a - c.on, b - a), right5: p(c.r5, c.on), wrong5: p(c.w5, c.on), right15: p(c.r15, c.on), wrong15: p(c.w15, c.on), caught5: p(c.got, c.t5), perDay: +(ch / ((b - a) / 1440)).toFixed(1), lasts: median(last), short: p(last.filter((x) => x < 15).length, last.length) };
}
const out = Object.entries(rules).map(([id, r]) => { const o = line(r); return { id, train: score(o, parts.train), val: score(o, parts.val) }; });
fs.writeFileSync(path.join(ROOT, 'data/card.json'), JSON.stringify(out, null, 0));
const ok = out.filter((o) => !/^present/.test(o.id) && o.train.wait <= 60 && o.train.lasts >= 30), least = Math.min(...ok.map((o) => o.train.wrong5));
console.log('within 1 point of the least on Train:', ok.filter((o) => o.train.wrong5 <= least + 1).map((o) => `${o.id} (${o.train.wrong5})`).join('\n  '));
for (const o of out) console.log(o.id.slice(0, 118).padEnd(119), ['train', 'val'].map((p) => { const q = o[p]; return `WAIT ${q.wait} | M5 ${q.right5}/${q.wrong5} M15 ${q.right15}/${q.wrong15} | caught ${q.caught5} | ${q.perDay}/day ${q.lasts}m short ${q.short}`; }).join('  ##  '));
