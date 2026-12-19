/*
 * Finds real candle-by-candle stories for the mockup sheets (writes data/stories.json):
 *  - life:  one line's whole life on the chart (born, touched, broken, retested, gone) within ~30 closes;
 *  - held:  a running candle that pierces or breaks a shown line during the candle (developing) and closes
 *           back on its side: the line holds, nothing is kept of the developing mark;
 *  - broke: a running candle whose developing break the close confirms.
 * The running candle minute by minute is made of the real M1 candles (lib/sim.js).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { trendlineHistory, trendlineReading } from '../../../src/analyzers/trendlines.js';
import { joinBars } from '../../../src/data/rsiFeed.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const D = JSON.parse(fs.readFileSync(path.join(here, '../data/candles.json')));
const m5 = D.M5.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
const m1 = D.M1.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
const M1_FROM = D.M1[0][0] + 1000 * 60_000, KEPT = 999, M5 = 300_000;
const H = (e) => trendlineHistory(m5.slice(e - KEPT, e)); // the history of the candle opening at m5[e].t
const runningAt = (T, m) => { const k = m1.findIndex((b) => b.t >= T); return joinBars(m1.slice(k, k + m), T); };
const eFrom = m5.findIndex((b) => b.t >= M1_FROM);

// ---- life: the run over every close, by line id: the close each thing happened at (shown on the chart) ----
const life = new Map();
for (let e = eFrom; e < m5.length - 1; e++) {
  const h = H(e), R = trendlineReading(h, null);
  for (const L of R?.lines ?? []) {
    const x = life.get(L.id) ?? { id: L.id, d: L.d, first: e, closes: [] };
    x.closes.push({ e, st: L.st, n: L.touches.length, main: L.main, brk: L.brk, rt: L.rt, fails: L.fails.length, sure: L.sure, others: R.lines.length - 1 });
    x.last = e;
    life.set(L.id, x);
  }
}
let bestLife = null, richLife = null;
for (const x of life.values()) {
  const span0 = x.last - x.first;
  if (x.closes.length === span0 + 1 && span0 <= 40 && x.closes[0].n <= 3 && x.closes.some((c) => c.fails) && x.closes.some((c) => c.st === 'retest')) {
    const rich = Math.max(...x.closes.map((c) => c.n)) * 6 + (x.closes.some((c) => c.st === 'forming') ? 15 : 0) - span0 * 0.3 - x.closes.reduce((a, c) => a + c.others, 0) * 0.5;
    if (!richLife || rich > richLife.score) richLife = { ...x, score: rich };
  }
  const sts = new Set(x.closes.map((c) => c.st));
  const span = x.last - x.first, gaps = x.closes.length !== span + 1;
  if (gaps || span > 40 || span < 12 || x.closes[0].n > 3) continue;
  const score = (sts.has('broken') ? 30 : 0) + (sts.has('retest') ? 40 : 0) + Math.max(...x.closes.map((c) => c.n)) * 6 + (sts.has('forming') ? 15 : 0) + (sts.has('strong') ? 10 : 0) - span * 0.3
    - x.closes.reduce((a, c) => a + c.others, 0) * 1.5 + (x.closes.some((c) => c.fails) ? 12 : 0);
  if (!bestLife || score > bestLife.score) bestLife = { ...x, score };
}

// ---- held / broke: a candle whose running reading shows pierce / break at some minute ----
let held = null, broke = null;
for (let e = eFrom; e < m5.length - 2; e++) {
  const h = H(e), T = m5[e].t;
  const R0 = trendlineReading(h, null);
  const mains = (R0?.lines ?? []).filter((L) => L.main && L.touches.length >= 3);
  if (!mains.length) continue;
  let prev = null;
  const lives = [];
  for (let m = 1; m <= 5; m++) {
    const r = trendlineReading(h, runningAt(T, m), prev);
    prev = r;
    lives.push(Object.fromEntries(r.lines.map((L) => [L.id, L.live])));
  }
  const next = trendlineReading(H(e + 1), null);
  for (const L of mains) {
    const seq = lives.map((x) => x[L.id]);
    const after = next?.lines.find((x) => x.id === L.id);
    const wasBreak = seq.includes('break') || seq.includes('pierce');
    if (wasBreak && after && after.st !== 'broken' && seq[4] !== 'break' && seq.filter((s) => s === 'break').length >= 1) {
      const score = seq.filter((s) => s === 'break').length * 10 + L.touches.length + (seq.includes('touch') ? 3 : 0);
      if (!held || score > held.score) held = { T, id: L.id, seq, score, n: L.touches.length };
    }
    if (seq[0] !== 'break' && seq.slice(2).includes('break') && after && after.st === 'broken') {
      const score = L.touches.length * 3 + (seq[0] === 'touch' || seq[1] === 'touch' ? 10 : 0) + (seq[0] == null ? 5 : 0);
      if (!broke || score > broke.score) broke = { T, id: L.id, seq, score, n: L.touches.length };
    }
  }
}

const out = {
  life: bestLife && { id: bestLife.id, from: m5[bestLife.first].t, to: m5[bestLife.last].t, closes: bestLife.closes.map((c) => ({ ...c, T: m5[c.e].t })) },
  life2: richLife && { id: richLife.id, from: m5[richLife.first].t, to: m5[richLife.last].t, closes: richLife.closes.map((c) => ({ ...c, T: m5[c.e].t })) },
  held, broke,
};
fs.writeFileSync(path.join(here, '../data/stories.json'), JSON.stringify(out, null, 1));
console.log('life', bestLife?.id, new Date(out.life.from).toISOString(), '→', new Date(out.life.to).toISOString());
for (const c of out.life.closes) console.log('  ', new Date(c.T).toISOString().slice(5, 16), c.st, c.n, c.main ? 'main' : 'side', 'brk', c.brk, 'sure', c.sure, 'rt', c.rt, 'fails', c.fails, 'others', c.others);
console.log('life2', richLife?.id, out.life2 && new Date(out.life2.from).toISOString(), richLife?.closes.length);
console.log('held', held && new Date(held.T).toISOString(), held?.seq, held?.n);
console.log('broke', broke && new Date(broke.T).toISOString(), broke?.seq, broke?.n);
