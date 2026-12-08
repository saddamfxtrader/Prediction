import test from 'node:test';
import assert from 'node:assert/strict';
import { CandleSession } from '../src/session/candleSession.js';
import { BIAS_FACTORS, FAST_FACTORS, SECTION_ORDER } from '../src/engine/sectionBias.js';
import { masterBias } from '../src/engine/masterBias.js';
import { parseDepth } from '../src/analyzers/liquidity.js';
import { frameOf } from '../src/ui/pipModel.js';
import { upDownPct } from '../src/ui/format.js';
import { MarketDataManager } from '../src/data/marketData.js';
import { RenderLoop } from '../src/ui/renderLoop.js';

/*
 * Rules that must hold for every candle, checked on synthetic replays (not on one hand-made
 * case): no two meter factors say the same thing, a mirrored candle reads as the exact
 * opposite in every factor (one event, one sign, everywhere), and the Close Estimate's two
 * sides add up to one, also as the whole percentages on screen.
 */

const OPEN = 100_000;
const SIG = 0.00006;
const ctx = (mirror = false) => ({
  atr1h: 420, sigma1s: SIG, sigma5m: SIG * Math.sqrt(300), avgRange5m: 120, medianMinuteVol: 14,
  // the previous candle's range, mirrored with the candle
  prevHigh: mirror ? 2 * OPEN - 99_880 : 100_150, prevLow: mirror ? 2 * OPEN - 100_150 : 99_880,
  priorDayDelta: mirror ? 300 : -300,
});
const rngOf = (seed) => {
  let x = seed;
  const rand = () => (x = (x * 48271) % 2147483647) / 2147483647;
  return { rand, normal: () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand()) };
};

/**
 * One M15 candle (900 s) from a seed, in one of many shapes: a drift that may turn part way
 * (a V or a fade), waves and noise; volume comes in bursts (a slow random level, as real
 * volume does) and is larger on big moves; the taker buy share follows the move; a book
 * every 3 s. mirror = the same candle upside down around the open (every price reflected,
 * buyers and sellers swapped, bids and asks swapped).
 */
function candle(seed, mirror = false, secs = 900) {
  const { rand, normal } = rngOf(seed);
  const drift1 = (rand() - 0.5) * 0.6, drift2 = (rand() - 0.5) * 0.6; // $/s, before and after the turn
  const turn = Math.floor(secs * (0.2 + rand() * 0.6));
  const wave = 10 + rand() * 50, period = 60 + rand() * 180;
  const noise = 2 + rand() * 5;
  const m = (p) => (mirror ? 2 * OPEN - p : p);
  const s = new CandleSession(0, OPEN, ctx(mirror), () => null, 'M15');
  let p = OPEN, dev = 0, level = 0, trend = 0;
  for (let i = 0; i < secs; i++) {
    const o = p;
    dev = dev * 0.97 + noise * normal();
    level = level * 0.995 + 0.1 * normal(); // log volume level: bursts and lulls
    trend += i < turn ? drift1 : drift2;
    p = OPEN + trend + wave * Math.sin((i / period) * 2 * Math.PI) + dev;
    const up = p - o;
    const v = 0.22 * Math.exp(level + 0.6 * normal()) * (Math.abs(up) > 2 * noise ? 3 : 1);
    const share = Math.min(0.95, Math.max(0.05, 0.5 + up / (8 * noise) + 0.1 * normal()));
    const wigUp = Math.abs(normal()) * 1.5, wigDn = Math.abs(normal()) * 1.5;
    const hi = Math.max(o, p) + wigUp, lo = Math.min(o, p) - wigDn;
    const bv = v * (mirror ? 1 - share : share);
    s.addBar({ t: i * 1000, o: m(o), h: mirror ? m(lo) : hi, l: mirror ? m(hi) : lo, c: m(p), v, bv, n: 3 + Math.round(v * 20) });
    if (i % 3 === 0) {
      const bids = [], asks = [];
      for (let k = 0; k < 20; k++) {
        // the book leans with the move a little, and has one wall each side
        const bq = 0.05 + Math.abs(normal()) * 0.6 * (up > 0 ? 1.3 : 1) + (k === 12 ? 6 : 0);
        const aq = 0.05 + Math.abs(normal()) * 0.6 * (up < 0 ? 1.3 : 1) + (k === 15 ? 7 : 0);
        bids.push([p - 0.01 - k * 0.5, bq]);
        asks.push([p + 0.01 + k * 0.5, aq]);
      }
      // mirrored: the bids become asks at the reflected prices, and the other way round
      const book = mirror
        ? { bids: asks.map(([x, q]) => [m(x).toFixed(2), q.toFixed(4)]), asks: bids.map(([x, q]) => [m(x).toFixed(2), q.toFixed(4)]) }
        : { bids: bids.map(([x, q]) => [x.toFixed(2), q.toFixed(4)]), asks: asks.map(([x, q]) => [x.toFixed(2), q.toFixed(4)]) };
      s.addBook(parseDepth(book), i * 1000 + 500);
    }
  }
  return s.snapshot();
}

const SEEDS = Array.from({ length: 40 }, (_, i) => 1009 + i * 7919);
const snaps = SEEDS.map((seed) => candle(seed));
const mirrors = SEEDS.map((seed) => candle(seed, true));

/** Every factor the Master Meter counts, and the fast ones (triangle, TURN?), once each. */
const meterFactors = SECTION_ORDER.flatMap((id) => BIAS_FACTORS[id].filter((f) => f.meter !== false));
const fastOnly = Object.values(FAST_FACTORS).flat().filter((f) => !meterFactors.some((g) => g.id === f.id));
const finite = (x) => x != null && Number.isFinite(x);
/**
 * Price buckets (volume profile, value area, POC) sit on fixed price steps, which a mirror
 * does not map onto each other exactly, so the factors built on them get some room.
 */
const BUCKETS = new Set(['vwap.value', 'vwap.poc']);

function correlation(xs, ys) {
  const pairs = xs.map((x, i) => [x, ys[i]]).filter(([x, y]) => finite(x) && finite(y));
  if (pairs.length < 20) return null;
  const mx = pairs.reduce((a, [x]) => a + x, 0) / pairs.length;
  const my = pairs.reduce((a, [, y]) => a + y, 0) / pairs.length;
  let sxy = 0, sxx = 0, syy = 0;
  for (const [x, y] of pairs) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; }
  return sxx > 1e-12 && syy > 1e-12 ? sxy / Math.sqrt(sxx * syy) : null;
}

test('replays give data: every meter factor has a value in a good share of the candles', () => {
  // swing events (HH/LL, HL/LH, BOS) need swings, so not every candle has them; a CHoCH (a break
  // the other way after one) and a confirmed absorption are rarer still (the absorption has its
  // own scenario below)
  const least = { 'structure.choch': 1, 'flow.absorbed': 1 };
  const few = meterFactors.map((f) => [f.id, snaps.filter((s) => finite(f.fn(s))).length])
    .filter(([id, n]) => n < (least[id] ?? 10)).map(([id, n]) => `${id}: ${n} of ${snaps.length}`);
  assert.deepEqual(few, []);
});

/**
 * Measured overlaps allowed above the 0.98 limit, each with its reason. Volume Above / Below
 * VWAP is Time Above / Below VWAP weighted by each second's volume; in these replays volume
 * does not depend on the side of VWAP, so the two differ by noise only (0.984 here). On the
 * market they differ exactly when volume favours one side, which is what the factor is for.
 * A true duplicate (the old pressure.recovery = price.fromExtreme) reads 0.999 here.
 */
const ALLOWED = { 'vwap.timeAbove ~ vwap.volume': 0.99 };

test('no two meter factors are near duplicates (|correlation| ≤ 0.98 over the replays)', () => {
  // the same information counted twice moves the needle twice
  const both = [...snaps, ...mirrors];
  const values = meterFactors.map((f) => both.map((s) => f.fn(s)));
  const high = [];
  for (let i = 0; i < meterFactors.length; i++) {
    for (let j = i + 1; j < meterFactors.length; j++) {
      const r = correlation(values[i], values[j]);
      const pair = `${meterFactors[i].id} ~ ${meterFactors[j].id}`;
      if (r != null && Math.abs(r) > (ALLOWED[pair] ?? 0.98)) high.push(`${pair}: ${r.toFixed(3)}`);
    }
  }
  assert.deepEqual(high, []);
  // the check can see a duplicate: the factor taken out of the meter for being one
  const all = SECTION_ORDER.flatMap((id) => BIAS_FACTORS[id]);
  const of = (id) => both.map((s) => all.find((f) => f.id === id).fn(s));
  assert.ok(correlation(of('pressure.recovery'), of('price.fromExtreme')) > 0.98);
  assert.equal(all.find((f) => f.id === 'pressure.recovery').meter, false);
});

test('one event, one sign: a mirrored candle reads as the exact opposite in every factor', () => {
  // f(candle) + f(mirror) = 1 for every factor: an up move, a buyer, a bid, a low that held
  // counts for the bulls in every factor, and its mirror for the bears by the same amount.
  const bad = [];
  for (const f of [...meterFactors, ...fastOnly]) {
    const tol = BUCKETS.has(f.id) ? 0.15 : 0.02;
    snaps.forEach((s, i) => {
      const a = f.fn(s), b = f.fn(mirrors[i]);
      if (finite(a) !== finite(b)) bad.push(`${f.id} seed ${SEEDS[i]}: ${a} vs ${b}`);
      else if (finite(a) && Math.abs(a + b - 1) > tol) bad.push(`${f.id} seed ${SEEDS[i]}: ${a.toFixed(3)} + ${b.toFixed(3)}`);
    });
  }
  assert.deepEqual(bad, []);
});

test('one event, one sign: a mirrored candle gives the opposite meter, pointer and section leans', () => {
  snaps.forEach((s, i) => {
    const a = masterBias(s, null, 'M15'), b = masterBias(mirrors[i], null, 'M15');
    assert.equal(a.ready, b.ready);
    if (!a.ready) return;
    assert.ok(Math.abs(a.net + b.net) < 2, `seed ${SEEDS[i]}: ${a.net} vs ${b.net}`);
    if (finite(a.pointer?.net)) assert.ok(Math.abs(a.pointer.net + b.pointer.net) < 2, `pointer ${a.pointer.net} vs ${b.pointer.net}`);
    const flip = { bull: 'bear', bear: 'bull', even: 'even' };
    for (const row of a.rows) {
      const other = b.rows.find((r) => r.id === row.id);
      // a lean right at the edge of the even band may round either way
      if (row.lean && Math.abs(row.bull - 50) > 7) assert.equal(other.lean, flip[row.lean], `${row.id} seed ${SEEDS[i]}`);
    }
  });
});

/**
 * Effort without result, the event Order Flow once read both ways (Bear as absorption, Bull as
 * a minute's divergence): buyers hit the candle's high hard for a minute, price does not move,
 * then it falls. One rule now: the passive side won, so it is bearish, and its mirror bullish.
 */
function absorbedAtHigh(mirror = false) {
  const m = (p) => (mirror ? 2 * OPEN - p : p);
  const s = new CandleSession(0, OPEN, ctx(mirror), () => null, 'M15');
  let p = OPEN;
  const bar = (i, c, v, share) => {
    const o = p;
    p = c;
    s.addBar({ t: i * 1000, o: m(o), h: m(mirror ? Math.min(o, c) : Math.max(o, c)), l: m(mirror ? Math.max(o, c) : Math.min(o, c)),
      c: m(c), v, bv: v * (mirror ? 1 - share : share), n: 10 });
  };
  let i = 0;
  for (; i < 300; i++) bar(i, OPEN + (100 * (i + 1)) / 300 + (i % 2 ? 0.5 : -0.5), 0.2, 0.6); // a climb to the high
  for (; i < 360; i++) bar(i, OPEN + 100 + (i % 3) - 1, 1.5, 0.85);                         // heavy buying, no progress
  for (let k = 1; i < 480; i++, k++) bar(i, OPEN + 100 - (140 * k) / 120, 0.25, 0.4);        // then it falls
  for (; i < 600; i++) bar(i, OPEN - 40 + (i % 4), 0.2, 0.5);
  return s.snapshot();
}

test('one event, one sign: buying absorbed at the high is bearish, its mirror bullish', () => {
  const a = absorbedAtHigh(), b = absorbedAtHigh(true);
  const absorbed = BIAS_FACTORS.flow.find((f) => f.id === 'flow.absorbed');
  assert.ok(a.flow.buysAbsorbed >= 1 && a.flow.sellsAbsorbed === 0, JSON.stringify([a.flow.buysAbsorbed, a.flow.sellsAbsorbed]));
  assert.ok(absorbed.fn(a) < 0.5);
  assert.deepEqual([b.flow.sellsAbsorbed, b.flow.buysAbsorbed], [a.flow.buysAbsorbed, a.flow.sellsAbsorbed]);
  assert.ok(Math.abs(absorbed.fn(a) + absorbed.fn(b) - 1) < 1e-12);
  // and every other factor mirrors too
  for (const f of [...meterFactors, ...fastOnly]) {
    const x = f.fn(a), y = f.fn(b);
    if (finite(x)) assert.ok(Math.abs(x + y - 1) < (BUCKETS.has(f.id) ? 0.15 : 0.02), `${f.id}: ${x} + ${y}`);
  }
});

test('Close Estimate: Up + Down = 1 through the meter, and the shown percentages add to 100', () => {
  for (let up = 0; up <= 1.0000001; up += 0.005) {
    const shown = upDownPct(up);
    assert.equal(shown.up + shown.down, 100, `up ${up}`);
    assert.ok(shown.up >= 0 && shown.down >= 0);
  }
  assert.equal(upDownPct(null), null);
  // the meter passes the estimate through as two sides (bull.close = Up, bear.close = Down)
  const s = snaps[0];
  for (const up of [0.03, 0.335, 0.5, 0.505, 0.6449, 0.995]) {
    const snap = { ...s, probability: { ok: true, up, down: 1 - up, bull: up * 0.8, bear: (1 - up) * 0.8, neutral: 0.2, n: 250 } };
    const m = masterBias(snap, null, 'M15');
    assert.ok(Math.abs(m.bull.close + m.bear.close - 1) < 1e-12, `${up}`);
    const f = frameOf({ id: 'M15', label: 'M15', live: true, snap, model: m });
    const read = (t) => Number(t.replace(/[^0-9]/g, ''));
    assert.equal(read(f.up) + read(f.down), 100, `${f.up} ${f.down}`);
  }
});

test('a live trade reaches the drawing with every timer stopped (a phone in the background)', () => {
  // the page's wiring (main.js): socket message → onData → RenderLoop.data() → render, which
  // repaints the dashboards and the floating window (pip.test.js: a changed picture is painted)
  let t = 0, drawn = 0;
  const loop = new RenderLoop(() => drawn++, { now: () => t, setTimer: () => {} }); // timers never fire
  const quiet = async () => [];
  const feed = new MarketDataManager({
    timeframes: ['M15'], onChange: () => loop.change(), onData: () => loop.data(),
    exchange: { klines: quiet, klineRange: quiet, aggTrades: quiet, serverTime: async () => Date.now() },
    futures: { prune() {}, checkAlive() {}, wake() {} },
  });
  feed.engines.M15.ingest = () => {};
  let a = 1;
  for (let k = 0; k < 10; k++) {
    t += 600;
    const E = Date.now();
    feed.socket.onMessage('aggTrade', { a: a++, p: '100000', q: '0.1', T: E, E, m: false, f: 1, l: 1 });
  }
  assert.equal(drawn, 10, 'each trade 600 ms apart is drawn at once');
  t += 100;
  feed.socket.onMessage('aggTrade', { a: a++, p: '100001', q: '0.1', T: Date.now(), E: Date.now(), m: false, f: 1, l: 1 });
  assert.equal(drawn, 10, 'not more than twice a second');
  feed.socket.stop?.();
});
