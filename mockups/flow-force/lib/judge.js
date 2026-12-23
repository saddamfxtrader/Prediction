/* A rule with its cuts frozen (numbers from the learning rows), said on any rows, and what it is worth: right %, gaps, 95 % limits by whole days. */
import { DAY } from '../../rsi-pullback/lib/lab.js';

/** { parts: [{ name, tail, share, lo, hi }], how, at } */
export const freeze = (rule, sheet) => ({ how: rule.how, at: rule.at ?? null, parts: rule.parts.map(([name, tail, share]) => { const [lo, hi] = sheet.cut(name, share); return { name, tail, share, lo, hi }; }) });
/** The score of row k: a part +1 in its good tail, −1 in the other, 0 between or silent. */
export const partAt = (p, E, k) => { const v = E[p.name][k], g = p.tail === 'hi' ? 1 : -1; return v >= p.hi && (p.share < 0.5 || v > p.lo) ? g : v <= p.lo ? -g : 0; };
/** What the rule says at every row: +1 support, −1 the very opposite, 0 silent; and the score. */
export function say(Z, E, n) {
  const word = new Int8Array(n), score = new Int8Array(n);
  for (let k = 0; k < n; k++) { let s = 0, up = 0, dn = 0; for (const p of Z.parts) { const v = partAt(p, E, k); s += v; if (v > 0) up++; if (v < 0) dn++; } score[k] = s; const all = Z.parts.length, need = Z.how === 'any' ? 1 : all; word[k] = Z.how === 'sum' ? (s >= Z.at ? 1 : s <= -Z.at ? -1 : 0) : up >= need ? 1 : dn >= need ? -1 : 0; }
  return { word, score };
}
const right = (w, l) => (w + l ? (100 * w) / (w + l) : NaN);
export const r2 = (x) => (Number.isFinite(x) ? Math.round(100 * x) / 100 : null);
/** Right % of the rows a says yes to, of the rows b says yes to, their gap and its 95 % limits (days drawn again, 1000 times). */
export function gapOf(R, rows, a, b, many = 1000) {
  const from = Math.floor(R.t[rows[0]] / DAY), days = Math.floor(R.t[rows[rows.length - 1]] / DAY) - from + 1, C = [0, 1, 2, 3].map(() => new Float64Array(days)), T = [0, 0, 0, 0]; let na = 0, nb = 0; const live = new Uint8Array(days);
  for (const k of rows) { const d = Math.floor(R.t[k] / DAY) - from, w = R.win[k], A = a(k), B = b(k); live[d] = 1; if (A) na++; if (B) nb++; if (!w) continue; if (A) { const q = w > 0 ? 0 : 1; C[q][d]++; T[q]++; } if (B) { const q = w > 0 ? 2 : 3; C[q][d]++; T[q]++; } }
  const list = []; for (let d = 0; d < days; d++) if (live[d]) list.push(d); let s = 11; const rnd = () => { s = (s * 48271) % 2147483647; return s / 2147483647; }, g = new Float64Array(many);
  for (let q = 0; q < many; q++) { let w = 0, x = 0, y = 0, z = 0; for (let j = 0; j < list.length; j++) { const d = list[Math.floor(rnd() * list.length)]; w += C[0][d]; x += C[1][d]; y += C[2][d]; z += C[3][d]; } g[q] = right(w, x) - right(y, z); }
  const o = Float64Array.from(g).sort(); return { n: na, right: r2(right(T[0], T[1])), 'rest n': nb, 'rest right': r2(right(T[2], T[3])), gap: r2(right(T[0], T[1]) - right(T[2], T[3])), '95 %': [r2(o[Math.floor(0.025 * many)]), r2(o[Math.floor(0.975 * many)])], draws: g };
}
export const mean = (R, rows, f, col) => { let s = 0, n = 0; for (const k of rows) if (f(k) && Number.isFinite(R[col][k])) { s += R[col][k]; n++; } return n ? s / n : NaN; };
