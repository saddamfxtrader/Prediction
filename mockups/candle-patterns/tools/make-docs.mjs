/*
 * The README's picture of the candle patterns and the patterns' names, drawn by the app's own code: docs/pip-candles.png, six floating-window pictures of real
 * moments (data/moments.json: the candles on the chart and the app's own readings, made of mockups/divergence-rows/.data/btc-m1.f64 when it is not there).
 *   node mockups/candle-patterns/tools/make-docs.mjs [out dir=docs]
 */
import fs from 'node:fs';
import { page } from '../../divergence-rows/tools/server.mjs';
import { PatternFeed } from '../../../src/data/patternFeed.js';
import { doubleHistory, doubleReading } from '../../../src/analyzers/doubles.js';
import { hsHistory } from '../../../src/analyzers/headShoulders.js';
import { flagHistory } from '../../../src/analyzers/flags.js';
import { tripleHistory } from '../../../src/analyzers/triples.js';
import { triangleHistory } from '../../../src/analyzers/triangles.js';
import { pennantHistory } from '../../../src/analyzers/pennants.js';
import { engulfHistory } from '../../../src/analyzers/engulfing.js';
import { candleHistory, candleReading } from '../../../src/analyzers/candlePatterns.js';

const HERE = new URL('../', import.meta.url).pathname, OUT = `${process.cwd()}/${process.argv[2] ?? 'docs'}`, FILE = `${HERE}data/moments.json`, M5 = 300_000;
/** The newest finished candle of each moment (UTC); the next one is running, all of it seen but its last minute. */
const WANT = [['2026-05-07T01:15', 'Hammer'], ['2026-04-24T13:30', 'Shooting Star'], ['2026-03-05T06:45', 'Morning Star'], ['2026-04-26T09:05', 'Evening Star'], ['2026-03-23T11:50', 'Inside Bar, একটি Bull Flag-এর ভেতরে'], ['2026-06-02T18:50', 'Head & Shoulders, নিশ্চিত']];
if (!fs.existsSync(FILE)) {
  const raw = fs.readFileSync(`${HERE}../divergence-rows/.data/btc-m1.f64`), F = new Float64Array(raw.buffer, raw.byteOffset, raw.byteLength / 8);
  const bar = (t, m = 5) => { const i = (t - F[0]) / 6e4; let h = -Infinity, l = Infinity; for (let q = i; q < i + m; q++) { h = Math.max(h, F[7 * q + 2]); l = Math.min(l, F[7 * q + 3]); } return { t, o: F[7 * i + 1], h, l, c: F[7 * (i + m - 1) + 4] }; };
  fs.writeFileSync(FILE, JSON.stringify(WANT.map(([at, name]) => {
    const T = Date.parse(`${at}:00Z`), C = Array.from({ length: 999 }, (_, k) => bar(T - (998 - k) * M5)), running = bar(T + M5, 4), feed = new PatternFeed(), doubles = doubleReading(doubleHistory(C), running);
    const patterns = feed.value({ hs: hsHistory(C), flag: flagHistory(C), triple: tripleHistory(C), triangle: triangleHistory(C), pennant: pennantHistory(C), running, doubles }), k = candleReading(candleHistory(C), engulfHistory(C));
    return { at, name, list: [...C.slice(-60), running].map((b) => [b.t, b.o, b.h, b.l, b.c]), read: { doubles: feed.over ? { ...doubles, pat: null } : doubles, patterns, engulfing: k.turn, inside: k.inside } };
  })));
}
const moments = JSON.parse(fs.readFileSync(FILE, 'utf8'));
for (const m of moments) console.log(m.at, m.name, Object.values(m.read).map((r) => r?.pat && `${r.pat.kind ?? 'double'} ${r.pat.st}`).filter(Boolean).join(', '));
const { pg, close } = await page(`<!doctype html><meta charset="utf-8"><body style='margin:0;background:#0b0f17;color:#cfd6e4;font:15px/1.55 system-ui,"Noto Sans Bengali",sans-serif'><div id="real" style="display:grid;grid-template-columns:700px 700px;gap:12px;padding:14px;width:max-content"></div><script type="module">
import { drawPip, chartOf, statusOf, smcOf, volOf } from '/src/ui/pipDraw.js';
for (const m of ${JSON.stringify(moments)}) { const L=m.list.map(([t,o,h,l,c])=>({t,o,h,l,c})), run=L.pop(), cv=document.createElement('canvas'), d=document.createElement('div'); cv.width=1401; cv.height=788; cv.style.cssText='width:700px;display:block;border-radius:14px';
  drawPip(cv.getContext('2d'), { live:true, status:statusOf({connection:'live',session:true,synced:true,stale:false}), chart:chartOf(L,run,'M5',[],62,null), smc:smcOf(null), vol:volOf(null), ...m.read }, { width:1401, height:788, radius:80, base:788 });
  d.innerHTML='<b style="color:#eef2f8">'+m.name+'</b> <span style="color:#9aa4b6">('+m.at.replace('T',' ')+' UTC)</span>'; d.append(cv); document.getElementById('real').append(d); }
await document.fonts.ready; window.ready=true</script>`, { deviceScaleFactor: 1.5 });
await (await pg.$('#real')).screenshot({ path: `${OUT}/pip-candles.png` }); console.log('wrote pip-candles.png');
await close();
