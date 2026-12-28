/**
 * v: votes by candle (1, −1, 0 on it or no data, 9 not measured there), [a, b): the candles, ref: RSI's. → { min: minutes on one side on the average (all the time ÷ the
 * sides taken; a close without a vote belongs to the side before it), med: the middle one, max: hours, same: % of the votes on RSI's side, hit: % of RSI's crossings that
 * this one crosses the same way within two candles, none: % without a vote, buy: % BUY }
 */
export function stat(v, [a, b], ref) {
  let s = 0, runs = 0, same = 0, both = 0, zero = 0, n = 0, sr = 0, st = 0, hit = 0, k = 0, buy = 0; const x = [], r = [], len = [];
  for (let i = a; i < b; i++) {
    if (v[i] === 9) continue; n++; if (!v[i]) zero++; if (v[i] > 0) buy++;
    if (v[i] && v[i] !== s) { if (s) { len.push(n - st); x.push([i, v[i]]); } s = v[i]; st = n; runs++; }
    if (ref[i] && ref[i] !== sr) { if (sr) r.push([i, ref[i]]); sr = ref[i]; }
    if (v[i] && ref[i]) { both++; if (v[i] === ref[i]) same++; }
  }
  for (const [i, q] of r) { while (k < x.length && x[k][0] < i - 2) k++; for (let j = k; j < x.length && x[j][0] <= i + 2; j++) if (x[j][1] === q) { hit++; break; } }
  len.sort((p, q) => p - q); const f = (y, d = 1) => +y.toFixed(d);
  return { min: f((5 * n) / runs), med: 5 * (len[len.length >> 1] ?? n), max: f((5 * (len.at(-1) ?? n)) / 60), same: f((100 * same) / both), hit: f((100 * hit) / r.length), none: f((100 * zero) / n), buy: f((100 * buy) / (n - zero), 0), days: f(n / 288) };
}
