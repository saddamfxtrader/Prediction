import test from 'node:test';
import assert from 'node:assert/strict';
import { SecondBarBuilder } from '../src/data/barBuilder.js';
import { CandleSession } from '../src/session/candleSession.js';
import { HistoryStore } from '../src/store/history.js';
import { SECTIONS } from '../src/ui/cards.js';
import { BRIEF_IDS, sectionBrief } from '../src/ui/briefs.js';
import { signed, pct, num, hhmm } from '../src/ui/format.js';

const T = Date.UTC(2026, 0, 5, 10);
const ctx = { atr1h: 400, sigma1s: 0.00006, sigma5m: 0.001, avgRange5m: 100, medianMinuteVol: 10, prevHigh: 100_100, prevLow: 99_900, priorDayDelta: 50 };
const BAD = /undefined|NaN|null|Infinity|N\/A\S|(^|[^\d.])-0(\.0+)?(?![\d.])/;

test('flush never closes a second the delayed stream can still deliver', () => {
  const out = [];
  const b = new SecondBarBuilder((x) => out.push(x));
  b.reset(T, 100);
  b.addTrade({ price: 100, qty: 1, time: T + 100, buyerIsMaker: false });
  b.flush(T + 3600); // stream is 2.1 s behind: only seconds before the newest trade are closed
  assert.equal(out.length, 0);
  assert.equal(b.addTrade({ price: 105, qty: 7, time: T + 1200, buyerIsMaker: false }), true);
  assert.equal(b.late, 0);
});

test('a trade for a second already closed by flush is counted as late; REST-covered is not', () => {
  const b = new SecondBarBuilder(() => {});
  b.reset(T + 5000, 100);
  assert.equal(b.addTrade({ price: 1, qty: 1, time: T + 4200, buyerIsMaker: false }), false);
  assert.equal(b.late, 0); // covered by REST
  b.flush(T + 20_000); // no trades for 15 s: quiet seconds are filled
  assert.equal(b.addTrade({ price: 1, qty: 1, time: T + 9000, buyerIsMaker: false }), false);
  assert.equal(b.late, 1);
});

test('no "-0" anywhere and no "N/A×" pace before the first bar', () => {
  assert.equal(signed(-0.004, 1), '0.0');
  assert.equal(pct(-0.0001, 3), '0.000%');
  assert.equal(num(-0.4, 0), '0');
  assert.equal(signed(-0.06, 1), '-0.1');
  const scan = (s) => {
    for (const sec of SECTIONS) for (const row of sec.rows) for (const d of row) {
      const [v, , sub] = d.get(s);
      assert.doesNotMatch(`${v} | ${sub}`, BAD, d.label);
    }
    for (const id of BRIEF_IDS) for (const [l, v] of sectionBrief(id, s).flat()) assert.doesNotMatch(v, BAD, `${id} ${l}`);
  };
  scan(new CandleSession(T, 100_000, ctx).snapshot());
  let x = 3, p = 100_000, o = p;
  const r = () => (x = (x * 48271) % 2147483647) / 2147483647;
  const s = new CandleSession(T, 100_000, ctx);
  for (let i = 0; i < 1800; i++) {
    p += (r() - 0.5) * 0.04;
    s.addBar({ t: T + i * 1000, o, h: Math.max(o, p), l: Math.min(o, p), c: p, v: 0.1, bv: 0.05, n: 2 });
    o = p;
  }
  scan(s.snapshot());
});

test('wick dominance and forming are N/A before the first bar', () => {
  const w = new CandleSession(T, 100_000, ctx).snapshot().wick;
  assert.equal(w.dominance, null);
  assert.equal(w.forming, null);
  const card = SECTIONS.find((x) => x.id === 'wick').rows[0][0];
  assert.equal(card.get(new CandleSession(T, 100_000, ctx).snapshot())[0], 'N/A');
});

test('candle window is 24-hour HH:MM', () => {
  assert.match(hhmm(T), /^\D*\d{2}\D\d{2}$|^[০-৯]{2}:[০-৯]{2}$/);
});

test('history drops records the dashboard cannot draw', () => {
  const good = { openTime: 1, result: 'Green', ohlc: {}, strength: {}, wick: {}, volume: {}, behavior: {}, events: [] };
  const mem = new Map([['btc-h1-history-v1', JSON.stringify([good, null, { openTime: 2 }, 5])]]);
  const h = new HistoryStore({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
  assert.deepEqual(h.records, [good]);
});

test('service worker shell lists every file under src/ (offline start)', async () => {
  const { readFile, readdir } = await import('node:fs/promises');
  const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  const files = (await readdir(new URL('../src/', import.meta.url), { recursive: true }))
    .filter((f) => f.endsWith('.js')).map((f) => `./src/${f.split('\\').join('/')}`);
  for (const f of files) assert.ok(sw.includes(`'${f}'`), `${f} missing from sw.js SHELL`);
});
