// Parity check: the app's featuresOf (src/engine/m5Signal.js) on the replay, at every 15-s look
// of every M5 candle of the given days, written as CSV to compare with the research features.
//   node parity.mjs ZIPS FROM TO OUT
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const R = new URL('../../../', import.meta.url).pathname.replace(/\/$/, '');
const { History, Replayer, readDayZip, upTo, DAY } = await import(`${R}/tools/replay.js`);
const { signalInput, SIGNAL_CANDLES } = await import(`${R}/tools/measure-m5.mjs`);
const { featuresOf, sigmaOf, FEATURES } = await import(`${R}/src/engine/m5Signal.js`);
const { SIGNAL } = await import(`${R}/src/config.js`);
const [zips, from, to, out] = process.argv.slice(2);
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const day = (t) => readDayZip(join(zips, `BTCUSDT-1s-${iso(t)}.zip`));
const first = Date.parse(`${from}T00:00:00Z`), last = Date.parse(`${to}T00:00:00Z`);
const hist = new History();
for (let d = first - 30 * DAY; d < first - 2 * DAY; d += DAY) hist.addDay(day(d));
const rp = new Replayer({ hist, everySec: 5 });
for (let d = first - 2 * DAY; d < first; d += DAY) { const s = day(d); hist.addDay(s); rp.day(s, () => {}, Infinity); }
const lines = [['m5', 'off', ...FEATURES].join(',')];
const sig = new Map();
for (let d = first; d <= last; d += DAY) {
  const secs = day(d);
  hist.addDay(secs);
  const fives = new Map(upTo(hist.m5, d + DAY, 289).filter((b) => b.t >= d).map((b) => [b.t, b]));
  rp.day(secs, (at) => {
    if (at.off % 15 || at.off < 60 || at.off > 285 || !at.frames.M5?.session) return;
    const five = fives.get(at.m5);
    if (!sig.has(at.m5)) sig.set(at.m5, sigmaOf(upTo(hist.m1, at.m5, SIGNAL.sigmaMinutes + 1)));
    const sigma = sig.get(at.m5);
    if (!five || !(sigma > 0)) return;
    const f = featuresOf(signalInput(at, five.o, sigma, upTo(hist.m5, at.m5, SIGNAL_CANDLES)));
    lines.push([at.m5, at.off, ...FEATURES.map((k) => +f[k].toFixed(6))].join(','));
  }, d);
  console.error(iso(d), lines.length);
}
writeFileSync(out, lines.join('\n'));
