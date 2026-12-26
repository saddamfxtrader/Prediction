/*
 * Expected Move: how far price is likely to go in the next 5, 15 and 60 minutes, counted at an M5 close from finished candles alone. Pure.
 * The distance d of a share q: in q of the cases the whole way (every high and low of the next h candles) stays inside close × (1 ± d).
 * The same up as down: it says nothing of the side. d = e^(fit of the log distance) × the share's own factor.
 */
export const HORIZONS = Object.freeze([{ id: '5m', n: 1 }, { id: '15m', n: 3 }, { id: '60m', n: 12 }]), SHARES = Object.freeze([50, 80, 95]), WINDOWS = Object.freeze([1, 3, 12, 48, 288]), NEEDS = 288, M5 = 3e5;
const FLOOR = 1e-5, LN = 4 * Math.log(2);
/** A candle's variance as its high and low tell it (Parkinson). */
export const spread = (b) => { const x = Math.log(b.h / b.l); return (x * x) / LN; };
/** The clock's part: the hour in New York (the busy hours go with its summer time), workday or weekend: 0 … 47. */
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23', weekday: 'short' }), kept = new Map();
export function clockOf(t) { const H = Math.floor(t / 36e5); let v = kept.get(H); if (v === undefined) { const p = Object.fromEntries(NY.formatToParts(H * 36e5).map((x) => [x.type, x.value])); v = Number(p.hour) + (p.weekday === 'Sat' || p.weekday === 'Sun' ? 24 : 0); kept.set(H, v); } return v; }
/** The logs of the usual candle size over the last 1, 3, 12, 48 and 288 candles; C ends with the candle just closed. */
export function measures(C) { let sum = 0, k = 0; const out = []; for (const w of WINDOWS) { for (; k < w; k++) sum += spread(C[C.length - 1 - k]); out.push(Math.log(Math.sqrt(sum / w) + FLOOR)); } return out; }
/** T: the close's time (the next candle's open). → [{ id, n, d: { 50, 80, 95 } }], d a share of the price; null without enough candles. */
export function expectedMove(C, T, model) {
  if (!(C?.length >= NEEDS)) return null; const x = measures(C);
  return HORIZONS.map(({ id, n }) => { const m = model[id]; let y = m.clock[clockOf(T)]; for (let i = 0; i < x.length; i++) y += m.b[i] * x[i]; const e = Math.exp(y); return { id, n, d: Object.fromEntries(SHARES.map((q) => [q, e * m.k[q]])) }; });
}
