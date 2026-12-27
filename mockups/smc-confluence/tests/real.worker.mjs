/* One quarter of the moments of real.test.mjs. Prices in whole cents, so that a price turned upside down is exact. */
import { parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { candles, windowAt, worldOf, YEAR } from '../lib/data.mjs';
import { smcAt } from '../lib/smcConfluence.mjs';
import { MS } from '../lib/smcContext.mjs';
import { MIRROR, mirrored } from '../../../tests/smcMoves.js';

const { part, parts, count } = workerData, cents = (l) => l.map((b) => ({ ...b, o: Math.round(b.o * 100), h: Math.round(b.h * 100), l: Math.round(b.l * 100), c: Math.round(b.c * 100) }));
// half of the moments about a signal of the year (so that every stage is among them), half spread evenly; every fifth minute and between two too
const given = JSON.parse(readFileSync(new URL('../data/year.json', import.meta.url))).list.map((x) => x.t), times = [];
for (let i = 0; i < count; i++) times.push(i % 2 ? given[Math.floor((i / count) * given.length)] + [0, 1, 7, 33, -11][i % 5] * MS.M1 : YEAR.from + 20 * MS.D1 + Math.floor((i / count) * 340 * 1440) * MS.M1 + (i % 7) * MS.M1);
times.sort((a, b) => a - b); const mine = times.slice(Math.floor((part * count) / parts), Math.floor(((part + 1) * count) / parts));
const all = candles(mine[0] - 41 * MS.D1 - (mine[0] % MS.D1), Math.ceil(mine.at(-1) / MS.D1 + 2) * MS.D1), out = { n: 0, ahead: [], mirror: [], said: {}, twice: [], level: [0, 0, 0] };
const near = (a, b) => a === b || (Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a))), same = (a, b) => (Array.isArray(a) ? a.length === b?.length && a.every((x, i) => same(x, b[i])) : near(a, b)), up = (p) => (p === null ? null : MIRROR - p);
for (const T of mine) {
  const now = windowAt(all, T), more = windowAt(all, T + 300 * MS.M5), join = (a, b) => [...a, ...b.filter((x) => x.t > a.at(-1).t)], C = Object.fromEntries(Object.entries(now).map(([k, l]) => [k, cents(l)])), L = Object.fromEntries(Object.entries(now).map(([k, l]) => [k, cents(join(l, more[k]))]));
  // the app's own level and lines (locked files, only read) do not mirror exactly by themselves: that is counted apart, and the draft is given their mirrored answer, so that only the draft is asked here
  const W = worldOf(C), a = smcAt(W, T), other = { SUP: 'RES', RES: 'SUP', SSL: 'BSL', BSL: 'SSL' }, own = out.n % 4 === 0; // (own: they read the longer lists by themselves too; else what they said of the same candles is used again)
  const later = smcAt(worldOf(L, own ? {} : { level: W.level, lines: W.lines }), T), M = worldOf(mirrored(C)), kept = { level: M.level, lines: M.lines };
  M.level = (t) => { const x = W.level(t); return x ? { ...x, role: other[x.role], price: MIRROR - x.price } : x; }; M.lines = (t) => { const x = W.lines(t); return x ? { ...x, lines: x.lines.map((l) => ({ ...l, d: -l.d })) } : x; };
  const m = smcAt(M, T), T5 = Math.floor(T / MS.M5) * MS.M5;
  if (own) { const x = W.level(T5), y = kept.level(T5), u = W.lines(T5)?.lines ?? [], v = kept.lines(T5)?.lines ?? [], id = (l, s) => JSON.stringify(l.map((q) => [q.d * s, q.st, q.touches, q.fails]).sort()); out.level[0]++; if ((x && other[x.role] + x.st) !== (y && y.role + y.st)) out.level[1]++; if (id(u, 1) !== id(v, -1)) out.level[2]++; }
  out.n++; const k = a.signal === 'NO TRADE' ? a.stage : `${a.signal}${a.full ? ' 10/10' : ''} ${a.stage}`; out.said[k] = (out.said[k] ?? 0) + 1;
  if (JSON.stringify(a) !== JSON.stringify(later)) out.ahead.push({ T, keys: Object.keys(a).filter((x) => JSON.stringify(a[x]) !== JSON.stringify(later[x])) });
  const root = {}; for (const c of a.conditions) if (c.u) { const r = `${c.d}|${c.root}`; root[r] = (root[r] ?? 0) + 1; if (root[r] > 2) out.twice.push({ T, r }); }
  const flip = { 'NO TRADE': 'NO TRADE', BUY: 'SELL', SELL: 'BUY', 'STRONG BUY': 'STRONG SELL', 'STRONG SELL': 'STRONG BUY' }, wrong = [];
  const is = (name, x, y) => { if (!same(x, y)) wrong.push([name, x, y]); };
  is('signal', flip[a.signal], m.signal); for (const x of ['stage', 'model', 'born', 'matched', 'total', 'neutral', 'events', 'known', 'evidence', 'passed', 'waits', 'veto', 'full']) is(x, a[x], m[x]); is('bull', a.bull, m.bear); is('bear', a.bear, m.bull); is('bullish', a.bullish, m.bearish); is('side', a.side, a.side ? -m.side : m.side);
  for (const x of ['price', 'invalid', 'target', 't1']) is(x, up(a[x]), m[x]); is('layers', a.layers.map((l) => l.state), m.layers.map((l) => l.state)); if (a.poi) { is('poi', [up(a.poi.hi), up(a.poi.lo), a.poi.kind, a.poi.state], [m.poi?.lo, m.poi?.hi, m.poi?.kind, m.poi?.state]); }
  a.conditions.forEach((c, i) => { const d = m.conditions[i]; is(`condition ${c.id}`, [c.d * c.r, c.u], [-d.d * d.r || 0, d.u]); });
  if (wrong.length) out.mirror.push({ T, wrong });
}
parentPort.postMessage(out);
