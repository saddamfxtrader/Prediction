/*
 * The names on the chart, counted: at 1,500 moments of the development data (spread evenly, the running candle at its close), in the wide, the square and the tall
 * picture: how many patterns are on the chart, how many of them are named, how much of a name's box candles cover, and whether a name lies on any other word.
 * A letter is taken 0.6 of its size wide (the app's own font is narrower).   node mockups/candle-patterns/tools/names.mjs      four workers → data/names.json
 */
import fs from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { drawPip, chartOf, smcOf, statusOf, volOf } from '../../../src/ui/pipDraw.js';
import { PATTERN_NAMES } from '../../../src/ui/patternName.js';
import { pictureSize } from '../../../src/ui/videoPip.js';
import { PatternFeed } from '../../../src/data/patternFeed.js';
import { doubleHistory, doubleReading } from '../../../src/analyzers/doubles.js';
import { hsHistory } from '../../../src/analyzers/headShoulders.js';
import { flagHistory } from '../../../src/analyzers/flags.js';
import { tripleHistory } from '../../../src/analyzers/triples.js';
import { triangleHistory } from '../../../src/analyzers/triangles.js';
import { pennantHistory } from '../../../src/analyzers/pennants.js';
import { engulfHistory } from '../../../src/analyzers/engulfing.js';
import { candleHistory, candleReading } from '../../../src/analyzers/candlePatterns.js';

const HERE = new URL('../', import.meta.url).pathname, JOBS = 4, MOMENTS = 1500, SHAPES = { wide: 16 / 9, square: 1, tall: 0.5625 };
if (isMainThread) {
  const parts = await Promise.all(Array.from({ length: JOBS }, (_, k) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: k }).on('message', ok).on('error', no)))), out = {};
  for (const k of Object.keys(SHAPES)) { const s = (f) => parts.reduce((a, p) => a + p[k][f], 0); out[k] = { pictures: s('pictures'), patterns: s('patterns'), named: s('named'), onAWord: s('hit'), otherWordsMoved: s('moved'), candlesBehindPercent: +((100 * s('behind')) / s('named')).toFixed(1) }; }
  console.log(out); fs.writeFileSync(`${HERE}data/names.json`, JSON.stringify(out, null, 1));
} else {
  const raw = fs.readFileSync(`${HERE}../divergence-rows/.data/btc-m1.f64`), F = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8), i0 = (Date.UTC(2025, 8, 1) - F[0]) / 6e4, i1 = (Date.UTC(2026, 6, 13) - F[0]) / 6e4, bars = [];
  for (let i = i0; i < i1; i += 5) { let h = -Infinity, l = Infinity; for (let q = i; q < i + 5; q++) { h = Math.max(h, F[7 * q + 2]); l = Math.min(l, F[7 * q + 3]); } bars.push({ t: F[7 * i], o: F[7 * i + 1], h, l, c: F[7 * i + 32] }); }
  const NAMES = new Set(Object.values(PATTERN_NAMES).flatMap((N) => Object.values(N))), out = Object.fromEntries(Object.keys(SHAPES).map((k) => [k, { pictures: 0, patterns: 0, named: 0, hit: 0, moved: 0, behind: 0 }]));
  const canvas = () => {
    const own = { font: '10px x', textAlign: 'left', fillStyle: '', texts: [], rects: [], size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; }, rect(x, y, w, h) { this.rects.push([x, y, x + w, y + h]); },
      fillText(s, x, y) { const z = this.size(), w = String(s).length * 0.6 * z, x0 = this.textAlign === 'right' ? x - w : this.textAlign === 'center' ? x - w / 2 : x; this.texts.push({ s: String(s), x0, x1: x0 + w, y0: y - 0.4 * z, y1: y + 0.4 * z }); }, createLinearGradient: () => ({ addColorStop() {} }) };
    return new Proxy(own, { get: (t, k) => (k in t ? t[k] : (t[k] = () => {})), set: (t, k, v) => { t[k] = v; return true; } });
  };
  for (let q = workerData; q < MOMENTS; q += JOBS) {
    const e = 1000 + Math.floor((q * (bars.length - 1001)) / MOMENTS), C = bars.slice(e - 999, e), running = bars[e], feed = new PatternFeed(), doubles = doubleReading(doubleHistory(C), running);
    const patterns = feed.value({ hs: hsHistory(C), flag: flagHistory(C), triple: tripleHistory(C), triangle: triangleHistory(C), pennant: pennantHistory(C), running, doubles }), k = candleReading(candleHistory(C), engulfHistory(C));
    const pats = { doubles: feed.over ? { ...doubles, pat: null } : doubles, patterns, engulfing: k.turn, inside: k.inside }, n = Object.values(pats).filter((r) => r?.pat).length;
    const base = { live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }), chart: chartOf(C.slice(-60), running, 'M5', [], 100, null), smc: smcOf(null), vol: volOf(null) };
    for (const [name, aspect] of Object.entries(SHAPES)) {
      const f = pictureSize(aspect), one = canvas(), two = canvas(), O = out[name]; drawPip(one, base, { ...f, radius: 60, base: f.height }); drawPip(two, { ...base, ...pats }, { ...f, radius: 60, base: f.height });
      const names = two.texts.filter((t) => NAMES.has(t.s)); O.pictures++; O.patterns += n; O.named += names.length;
      if (JSON.stringify(two.texts.filter((t) => !NAMES.has(t.s))) !== JSON.stringify(one.texts)) O.moved++;
      for (const t of names) { if (two.texts.some((o) => o !== t && o.x0 < t.x1 && o.x1 > t.x0 && o.y0 < t.y1 && o.y1 > t.y0)) O.hit++; O.behind += one.rects.reduce((s, [x0, y0, x1, y1]) => s + (x1 - x0 > 0.5 * f.width ? 0 : Math.max(0, Math.min(x1, t.x1) - Math.max(x0, t.x0)) * Math.max(0, Math.min(y1, t.y1) - Math.max(y0, t.y0))), 0) / ((t.x1 - t.x0) * (t.y1 - t.y0)); }
    }
  }
  parentPort.postMessage(out);
}
