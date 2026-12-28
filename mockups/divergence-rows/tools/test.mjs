/* node tools/test.mjs : lib/divergence.mjs on 13 July 2026 and three days before, at every close: only regular divergences, told by the price and the indicators themselves; the mirror of a market says the mirror; nothing changes when candles come after a sure one; RSI and ADX are the Midline's own numbers. */
import assert from 'node:assert/strict'; import { load, candlesTo } from './find.mjs'; import { seriesOf, divergences, DIV } from '../lib/divergence.mjs'; import { ownMarks } from '../../../src/analyzers/midline.js';
const F = load(), END = Date.UTC(2026, 6, 14); let told = 0, sure = 0;
for (const [tf, q, n] of [['M1', 1, 5760], ['M5', 5, 1152]]) {
  const C = candlesTo(F, END, q, n + 700), P = 2 * C[0].c, mirror = C.map((b) => ({ ...b, o: P - b.o, h: P - b.l, l: P - b.h, c: P - b.c, bv: b.v - b.bv })), A = seriesOf(C), B = seriesOf(mirror), seen = new Map();
  for (let e = 700; e < C.length; e++) { const L = C.slice(0, e + 1), D = divergences(L, A, tf), M = divergences(mirror.slice(0, e + 1), B, tf);
    assert.deepEqual(M.map((x) => [-x.d, x.i, x.j, x.pct, x.sure]).sort(), D.map((x) => [x.d, x.i, x.j, x.pct, x.sure]).sort());
    for (const x of D) { told++; const { i, j, d } = x, near = (X, k) => { const w = X.slice(Math.max(0, k - 1), Math.min(e, k + 1) + 1); return d > 0 ? Math.min(...w) : Math.max(...w); }, names = Object.keys(x.agree);
      if (d > 0) assert.ok(C[j].l < C[i].l, 'a lower low'); else assert.ok(C[j].h > C[i].h, 'a higher high'); for (const k of names) assert.ok(d > 0 ? near(A[k], j) > near(A[k], i) : near(A[k], j) < near(A[k], i), k); // (regular, never hidden)
      assert.ok(names.length >= DIV.least && x.pct >= 33 && x.pct <= 100 && j - i >= 4 && j - i <= 40 && x.k <= DIV.keep); for (let k = j + 1; k <= e; k++) assert.ok(d > 0 ? C[k].l >= C[j].l : C[k].h <= C[j].h, 'its swing holds');
      if (x.sure) { sure++; const id = `${d}${j}`, was = seen.get(id); if (was) assert.equal(was, `${i} ${x.pct}`); seen.set(id, `${i} ${x.pct}`); } } }
  const m = ownMarks(C, END); if (tf === 'M5') { assert.ok(Math.abs(m[3][0] - A.RSI.at(-1)) < 1e-9); assert.ok(Math.abs(m[2][0] - A.ADX.at(-1)) < 1e-6); assert.ok(Math.abs(m[6][0] - A.CVD.at(-1)) < 1e-6); }
}
console.log('ok:', told, 'told,', sure, 'of them sure');
