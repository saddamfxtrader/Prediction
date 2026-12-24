/* The properties the score must have, tried on real pieces of the market and on made-up ones (job of tools/properties.mjs). */
import { prepare, scoreAt, scoreStructure, sideTotal, START, SLOTS, withCfg } from './structureScore.js';
import { FINAL } from './final.js';
import { randomMarket } from './data.mjs';
const near = (a, b, e = 1e-6) => a === b || (a == null && b == null) || Math.abs(a - b) <= e;
const cutAt = (C, from, to) => Object.fromEntries(Object.entries(C).map(([k, l]) => { const ms = { M1: 6e4, M5: 3e5, M15: 9e5 }[k]; return [k, l.filter((b) => b.t >= from && b.t + ms <= to)]; }));
const map = (C, f) => Object.fromEntries(Object.entries(C).map(([k, l]) => [k, l.map(f)]));
const DAY = 864e5;
export function run(C, { from, to, part, cfgName, n }) {
  const cfg = cfgName === 'FINAL' ? FINAL : START;
  let s = 1234567 + part; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const R = { lookAhead: [0, 0, 0], reload: [0, 0], mirror: [0, 0, 0], scale: [0, 0, 0], sums: [0, 0, 0], bounds: [0, 0], window: { 400: [], 500: [], 999: [] }, mono: [0, 0], bad: [0, 0], examples: [] };
  const lim = (() => { const W = SLOTS.reduce((a, q) => a + prepare({ M1: [], M5: [], M15: [] }, cfg).W[q.id] * cfg.dedupe.slot[q.tf], 0) * cfg.align.max; return (100 * (W + cfg.K)) / (W + 2 * cfg.K); })();
  for (let k = 0; k < n; k++) {
    // every other time a made-up market
    const made = k % 3 === 2, src = made ? randomMarket(10 * 1440, 1000 * part + k) : cutAt(C, 0, 1); let D = src;
    if (!made) { const a = Math.floor((from + rnd() * (to - from - 11 * DAY)) / 9e5) * 9e5; D = cutAt(C, a, a + 10 * DAY); }
    const T0 = D.M1[0].t, P = prepare(D, cfg);
    for (let q = 0; q < 4; q++) {
      const asOf = T0 + 6 * DAY + Math.floor(rnd() * 4 * 1440) * 6e4, full = scoreAt(P, asOf, { detail: true }), cut = cutAt(D, 0, asOf);
      const only = scoreStructure({ candles: cut, asOf, cfg });
      R.lookAhead[0]++; const gap = Math.abs(full.bull - only.bull); if (gap > 1e-9) { R.lookAhead[1]++; R.lookAhead[2] = Math.max(R.lookAhead[2], gap); if (R.examples.length < 3) R.examples.push({ what: 'lookAhead', asOf, a: full.bull, b: only.bull, made, ids: full.ledger.filter((x) => { const y = only.ledger.find((z) => z.id === x.id); return !y || !near(x.final, y.final); }).map((x) => [x.id, x.state, x.reasons.join(), x.final, only.ledger.find((z) => z.id === x.id)?.reasons.join(), only.ledger.find((z) => z.id === x.id)?.final]).slice(0, 4) }); }
      if (q === 0) {
        R.reload[0]++; if (scoreStructure({ candles: cut, asOf, cfg }).bull !== only.bull) R.reload[1]++;
        const c0 = 400_000, m = (b) => ({ t: b.t, o: +(c0 - b.o).toFixed(2), h: +(c0 - b.l).toFixed(2), l: +(c0 - b.h).toFixed(2), c: +(c0 - b.c).toFixed(2), v: b.v, bv: +(b.v - b.bv).toFixed(8) });
        const mi = scoreStructure({ candles: map(cut, m), asOf, cfg }); R.mirror[0]++; const g = Math.abs(mi.bear - only.bull); if (g > 1e-6 || mi.bearPct !== only.bullPct) { R.mirror[1]++; R.mirror[2] = Math.max(R.mirror[2], g); if (R.examples.length < 6) R.examples.push({ what: 'mirror', g, ids: only.ledger.filter((x) => { const y = mi.ledger.find((z) => z.id === x.id && z.side === -x.side); return !y || !near(x.final, y.final, 1e-6); }).map((x) => { const y = mi.ledger.find((z) => z.id === x.id && z.side === -x.side); return [x.id, x.state, y?.state, x.reasons.join(), y?.reasons.join(), x.final, y?.final]; }).slice(0, 3) }); }
        const x10 = scoreStructure({ candles: map(cut, (b) => ({ ...b, o: b.o * 10, h: b.h * 10, l: b.l * 10, c: b.c * 10 })), asOf, cfg }); R.scale[0]++; const gs = Math.abs(x10.bull - only.bull); if (gs > 1e-6) { R.scale[1]++; R.scale[2] = Math.max(R.scale[2], gs); }
        // gaps, bad and shuffled candles: never NaN
        const dirty = map(cut, (b) => b); for (const l of Object.values(dirty)) for (let z = 0; z < 6; z++) { const at = l.length - 1 - Math.floor(rnd() * 200), w = Math.floor(rnd() * 6); if (w === 0) l.splice(at, 1); else if (w === 1) l[at] = { ...l[at], c: NaN }; else if (w === 2) l[at] = { ...l[at], v: 0, bv: 0 }; else if (w === 3) l[at] = { ...l[at], h: l[at].c, l: l[at].c, o: l[at].c }; else if (w === 4) [l[at], l[at - 1]] = [l[at - 1], l[at]]; else l[at] = null; }
        const dy = scoreStructure({ candles: dirty, asOf, cfg }); R.bad[0]++; if (dy.status === 'ok' ? !(dy.bull >= 0 && dy.bull <= 100 && Number.isFinite(dy.strength) && Number.isFinite(dy.B)) : dy.bullPct !== null) R.bad[1]++;
        if (!made) for (const w of [400, 500, 999]) { const x = scoreStructure({ candles: Object.fromEntries(Object.entries(cutAt(C, 0, asOf)).map(([id, l]) => [id, l.slice(-w)])), asOf, cfg }), y = scoreStructure({ candles: cutAt(C, asOf - 28 * DAY, asOf), asOf, cfg }); R.window[w].push(Math.abs(x.bull - y.bull)); }
      }
      R.sums[0]++; for (const side of [1, -1]) { const t = full.ledger.reduce((a, x) => a + (x.side === side ? x.final : 0), 0) + full.adjustments.reduce((a, x) => a + (x.side === side ? x.value : 0), 0), g = Math.abs(t - (side > 0 ? full.B : full.R)); if (g > 1e-7) { R.sums[1]++; R.sums[2] = Math.max(R.sums[2], g); } }
      R.bounds[0]++; if (!(full.bull <= lim && full.bull >= 100 - lim && full.bullPct + full.bearPct === 100)) R.bounds[1]++;
    }
  }
  // one more bullish item never lowers the bullish side
  const W = prepare({ M1: [], M5: [], M15: [] }, cfg).W;
  for (let k = 0; k < n * 400; k++) {
    const list = Array.from({ length: 1 + Math.floor(rnd() * 14) }, () => { const q = SLOTS[Math.floor(rnd() * 6)]; return { side: 1, slot: q.id, bar15: Math.floor(rnd() * 4), v: W[q.id] * rnd() * 1.6 }; });
    const a = sideTotal(list.map((x) => ({ ...x })), 1, cfg, W).sum, q = SLOTS[Math.floor(rnd() * 6)], b = sideTotal([...list, { side: 1, slot: q.id, bar15: Math.floor(rnd() * 4), v: W[q.id] * rnd() * 1.6 }], 1, cfg, W).sum;
    R.mono[0]++; if (b < a - 1e-9) R.mono[1]++;
  }
  R.lim = lim; return R;
}
