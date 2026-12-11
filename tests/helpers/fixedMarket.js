/*
 * A fixed, made-up market for tests that compare a result before and after a change:
 * the same 1-second prices for every request, and one second of live trades. The price is
 * a sum of waves of several lengths (hours down to seconds), so every timeframe has swings,
 * a previous candle and a value area near the price. Used by the Levels identity test
 * (levelStrength.test.js): the M15 list on this market was saved from the code before the
 * timeframes changed (tests/fixtures/m15-levels.json).
 */
export const FIXED_T = Date.UTC(2026, 0, 6, 14, 41, 30); // M15 opened 14:30, H1 14:00, H4 12:00, H8 08:00

const MS = { '1s': 1000, '1m': 60_000, '3m': 180_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000,
  '1h': 3_600_000, '4h': 14_400_000, '8h': 28_800_000, '1d': 86_400_000, '1w': 604_800_000 };

/** Price at second s (ms): deterministic, smooth on every scale. */
export function fixedPrice(s) {
  const x = s / 1000;
  const p = 100_000 + 900 * Math.sin(x / 61_000) + 380 * Math.sin(x / 9_700 + 1) + 140 * Math.sin(x / 1_900 + 2)
    + 45 * Math.sin(x / 260 + 3) + 9 * Math.sin(x / 17 + 4) + 3 * Math.sin(x * 1.7);
  return Math.round(p * 100) / 100;
}
const vol = (s) => 0.2 + ((Math.floor(s / 1000) * 2654435761) % 1000) / 400;

/** One bar of `step` ms from t, sampled (1s bars are exact). */
export function fixedBar(t, step) {
  if (step === 1000) {
    const o = fixedPrice(t), c = fixedPrice(t + 500);
    const v = vol(t);
    return { t, o, h: Math.max(o, c) + 0.5, l: Math.min(o, c) - 0.5, c, v, bv: v * 0.55, n: 3 };
  }
  const n = Math.min(240, step / 1000);
  let h = -Infinity, l = Infinity, v = 0;
  for (let i = 0; i < n; i++) {
    const p = fixedPrice(t + Math.floor((i * step) / n / 1000) * 1000);
    h = Math.max(h, p); l = Math.min(l, p);
  }
  for (let i = 0; i < 8; i++) v += vol(t + i * 7000);
  v *= step / 8000;
  const o = fixedPrice(t), c = fixedPrice(t + step - 1000) ;
  return { t, o, h: Math.max(h, o, c) + 0.5, l: Math.min(l, o, c) - 0.5, c, v, bv: v * 0.52, n: Math.round(step / 300) };
}

/** A fake exchange (the rest.js API) on the fixed market; now(): the feed's clock. */
export function fixedExchange(now, calls = []) {
  return {
    serverTime: async () => now(),
    klines: async (interval, { startTime, endTime, limit = 500 } = {}) => {
      calls.push(`${interval}:${limit}`);
      const step = MS[interval];
      if (!step) throw new Error(`interval ${interval}`);
      const last = Math.floor((endTime ?? now()) / step) * step;
      const first = startTime ?? last - (limit - 1) * step;
      const out = [];
      for (let t = first; t <= last && out.length < limit; t += step) out.push(fixedBar(t, step));
      return out;
    },
    klineRange: async (interval, step, from, to) => {
      calls.push(`range ${interval}`);
      const out = [];
      for (let t = from; t < to; t += step) out.push(fixedBar(t, step));
      return out;
    },
    aggTrades: async () => [],
  };
}

/** The live trades of second s (as the stream sends them). */
export function fixedTrades(s) {
  const p = fixedPrice(s);
  return [
    { a: s / 1000 * 2, p: String(p), q: '0.1', T: s + 100, E: s + 100, m: false, f: 1, l: 1 },
    { a: s / 1000 * 2 + 1, p: String(p + 0.5), q: '0.2', T: s + 600, E: s + 600, m: true, f: 1, l: 1 },
  ];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Starts a MarketDataManager on the fixed market at FIXED_T, waits until every engine is
 * synced, then stops its clock at FIXED_T. Returns the feed (its timers cleared by stop()).
 */
export async function fixedFeed(MarketDataManager, options = {}) {
  let feed;
  const calls = [];
  feed = new MarketDataManager({ onChange() {}, exchange: fixedExchange(() => feed.now(), calls),
    futures: { prune() {}, checkAlive() {}, wake() {}, start() {}, stop() {} }, ...options });
  feed.offset = FIXED_T - Date.now();
  feed.socket.connect = () => {};
  feed.socket.onOpen();
  const S = Math.floor((FIXED_T - 4000) / 1000) * 1000;
  for (const d of fixedTrades(S)) feed.socket.onMessage('aggTrade', d);
  for (let i = 0; i < 500 && !feed.list().every((e) => e.synced); i++) await sleep(20);
  if (!feed.list().every((e) => e.synced)) throw new Error(feed.list().map((e) => `${e.tf.id}: ${e.error}`).join(', '));
  await feed.day.refresh(feed.now(), true);
  feed.now = () => FIXED_T;
  feed.calls = calls;
  feed.stop = () => { for (const e of feed.list()) clearTimeout(e.retryTimer); };
  return feed;
}

/** A zone list in a plain, comparable form. */
export function plainZones(list) {
  return JSON.parse(JSON.stringify(list.map((z) => ({
    price: z.price, lo: z.lo, hi: z.hi, dist: z.dist, score: z.score, strength: z.strength, label: z.label,
    tfs: z.tfs, mtf: z.mtf, nearest: !!z.nearest, parts: z.parts, reactions: z.reactions,
    members: z.members.map((m) => ({ price: m.price, label: m.label, tf: m.tf ?? null, role: m.role ?? null, kind: m.kind ?? null })),
  }))));
}
