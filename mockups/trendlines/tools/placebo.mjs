/*
 * Placebo for the trendline touches (the same test the key-level engine got in README.md): does a
 * touch of a real line "hold" more often than a touch of a line of the same slope at another place?
 *  - real:    every touch of a line after its birth (while it runs), as the engine counts touches.
 *  - placebo: the same line moved up / down by 1 and 2 ATR (ATR at its birth, a fixed price shift:
 *             the same slope and life), its touches found by the same rule (the candle comes within
 *             TL_TOUCH ATR of it and closes on its side, touches in consecutive candles are one),
 *             over the same candles; none within 0.25 ATR of any real line of that side then.
 *  - held:    within 6 candles price went 1 ATR away from the line on its side before a candle
 *             closed beyond it (the measure in scan.mjs).
 * The difference's 95% CI by resampling whole days (day-cluster bootstrap, 2000 times), for the
 * first 2/3 of the days and the last 1/3 apart. A description of the past, no forecast.
 *   node mockups/trendlines/tools/placebo.mjs [--write]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { atrSeries } from '../../../src/analyzers/range.js';
import { trendlineHistory, TL_TOUCH } from '../../../src/analyzers/trendlines.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const raw = JSON.parse(fs.readFileSync(path.join(here, '../data/candles.json'), 'utf8'));
const m5 = raw.M5.map(([t, o, h, l, c]) => ({ t, o, h, l, c }));
const atr = atrSeries(m5);
const H = trendlineHistory(m5, { all: true });
const N = m5.length, WIN = 6, SHIFTS = [1, 2, -1, -2], APART = 0.25;

const lastOf = (L) => Math.min(N - 1, L.end ?? N - 1, L.brk != null ? L.brk - 1 : N - 1); // the last candle it ran (before a break)
const priceOf = (L, i, shift = 0) => L.ap + L.slope * (i - L.ai) + shift;

/** held: 1 ATR away on its side within WIN candles before a close beyond (a line of side d, its price at k: v(k)). */
function held(d, i, v) {
  for (let k = i + 1; k <= Math.min(N - 1, i + WIN); k++) {
    const b = m5[k], p = v(k);
    if (d * (b.c - p) < 0) return false;
    if (d * ((d > 0 ? b.h : b.l) - p) >= atr[k]) return true;
  }
  return false;
}
/** a touch by the engine's rule: within TL_TOUCH ATR (or beyond) and the close on the line's side. */
function touches(d, b, p, a) {
  const gx = d > 0 ? (b.l - p) / a : (p - b.h) / a, gc = d * (b.c - p) / a;
  return gc >= 0 && gx <= TL_TOUCH;
}

const alive = Array.from({ length: N }, () => ({ 1: [], [-1]: [] }));
for (const L of H.lines) for (let i = L.born; i <= lastOf(L); i++) alive[i][L.d].push(L);

const real = [], plac = [];
const day = (i) => Math.floor(m5[i].t / 86400000);
for (const L of H.lines) {
  const end = lastOf(L), aB = atr[L.born];
  for (const i of L.touches) if (i > L.born && i <= end) real.push({ day: day(i), ok: held(L.d, i, (k) => priceOf(L, k)) });
  for (const s of SHIFTS) {
    const shift = s * aB;
    let lastT = -9;
    for (let i = L.born + 1; i <= end; i++) {
      const p = priceOf(L, i, shift), a = atr[i];
      if (!touches(L.d, m5[i], p, a)) continue;
      const prev = lastT; lastT = i;
      if (i - prev <= 1) continue; // consecutive candles: one touch
      if (alive[i][L.d].some((R) => Math.abs(priceOf(R, i) - p) <= APART * a)) continue;
      plac.push({ day: day(i), ok: held(L.d, i, (k) => priceOf(L, k, shift)), s });
    }
  }
}

const days = [...new Set(m5.map((b) => Math.floor(b.t / 86400000)))].sort((a, b) => a - b);
const cut = days[Math.floor(days.length * 2 / 3)];
let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
function part(sel) {
  const r = real.filter((x) => sel(x.day)), p = plac.filter((x) => sel(x.day));
  const share = (xs) => xs.filter((x) => x.ok).length / Math.max(1, xs.length);
  const ds = [...new Set([...r, ...p].map((x) => x.day))];
  const by = (xs) => Object.fromEntries(ds.map((d) => [d, xs.filter((x) => x.day === d)]));
  const R = by(r), P = by(p), diffs = [];
  for (let k = 0; k < 2000; k++) {
    let rn = 0, rk = 0, pn = 0, pk = 0;
    for (let j = 0; j < ds.length; j++) {
      const d = ds[Math.floor(rnd() * ds.length)];
      rn += R[d].length; rk += R[d].filter((x) => x.ok).length;
      pn += P[d].length; pk += P[d].filter((x) => x.ok).length;
    }
    if (rn && pn) diffs.push(rk / rn - pk / pn);
  }
  diffs.sort((a, b) => a - b);
  const pc = (x) => +(100 * x).toFixed(1);
  return { days: ds.length, real: { n: r.length, held: pc(share(r)) }, placebo: { n: p.length, held: pc(share(p)) },
    diffPP: pc(share(r) - share(p)), ci95: [pc(diffs[Math.floor(0.025 * diffs.length)]), pc(diffs[Math.floor(0.975 * diffs.length)])],
    byShift: Object.fromEntries(SHIFTS.map((s) => { const q = p.filter((x) => x.s === s); return [s, { n: q.length, held: pc(share(q)) }]; })) };
}
const out = { window: WIN, away: 1, apart: APART, dev: part((d) => d < cut), holdout: part((d) => d >= cut), all: part(() => true),
  cutDay: new Date(cut * 86400000).toISOString().slice(0, 10) };
console.log(JSON.stringify(out, null, 1));
if (process.argv.includes('--write')) fs.writeFileSync(path.join(here, '../data/placebo.json'), JSON.stringify(out, null, 1));
