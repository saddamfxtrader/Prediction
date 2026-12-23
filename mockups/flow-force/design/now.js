/* In the page: a real moment as the app of now shows it (src/ of the working copy, served at /now/): its own feeds on the archive's candles, spot alone or with the futures. */
import { makeSim } from '/now/mockups/trendlines/lib/sim.js';
import { modelsAt, frameOf } from '/now/mockups/doubles/lib/pictures.js';
import * as app from '/now/src/ui/pipDraw.js';
import { rsiHistory } from '/now/src/analyzers/rsi.js';
import { RsiFeed } from '/now/src/data/rsiFeed.js';
import { VolumeFeed } from '/now/src/data/volumeFeed.js';

const M1 = 60_000, M5 = 300_000, M15 = 900_000, bare = (x) => ({ t: x.t, o: x.o, h: x.h, l: x.l, c: x.c }), r3 = (x) => Math.round(1000 * x) / 1000;
let sim = null, futures = null;
export async function start() { const get = async (f) => (await fetch(`/mockups/flow-force/.work/${f}`)).json(); sim = makeSim(await get('pictures.json')); futures = new Map((await get('pictures-futures.json')).map(([t, v, bv]) => [t, { v, bv }])); }
/** What src/data/futuresFeed.js would hold at a moment. */
function futuresAt(T, m, late) {
  const five = new Map(), high = new Map(), last = late ? T - 2 * M5 : T - M5; for (let t = last - 199 * M5; t <= last; t += M5) five.set(t, futures.get(t));
  for (let q = Math.floor((last + M5) / M15) * M15 - M15, k = 0; k < 999 && futures.has(q); q -= M15, k++) { const g = [0, 1, 2].map((i) => futures.get(q + i * M5)); high.set(q, { v: r3(g[0].v + g[1].v + g[2].v), bv: r3(g[0].bv + g[1].bv + g[2].bv) }); }
  const f = futures.get(T); return { five, high: new Map([...high].reverse()), last, loading: false, running: { t: T, v: (f.v * m) / 5, bv: (f.bv * m) / 5, at: T + m * M1 } };
}
/** T, m: the running candle's open time and the minutes gone in it. src: 'spot' | 'both'; how: 'late' (M1's last candle is not here yet), 'late futures', 'none' (no volume). */
export function at(T, m, { src = 'spot', how = '' } = {}) {
  const B = modelsAt(sim, T, m), x = sim.candle(T), now = T + m * M1, m15 = sim.finished('M15', now), m1 = sim.finished('M1', now), kept = how === 'late' ? m1.filter((b) => b.t < T - M1) : m1.filter((b) => b.t < T), run = m1.filter((b) => b.t >= T);
  const structures = { state: { M1: { candles: kept, last: kept.at(-1).t }, M15: { candles: m15, last: m15.at(-1).t } } }, feed = new RsiFeed({ structures: { state: { M15: { candles: m15.map(bare) } } } }), rsi = feed.value({ now, m5: { history: rsiHistory(sim.finished('M5', T).map(bare), M5), running: bare(B.running) } });
  const seconds = { bars: new Map(run.flatMap((b) => Array.from({ length: 60 }, (_, s) => [b.t + 1000 * s, { v: b.v / 60, bv: b.bv / 60 }]))) }, volume = new VolumeFeed({ structures, seconds, futures: src === 'both' ? futuresAt(T, m, how === 'late futures') : null });
  const flow = how === 'none' ? volume.value({ now }) : volume.value({ now: how === 'late futures' ? T + 5000 : now, judged: feed.last?.judged, rsi }), model = { ...B.after, chart: app.chartOf(x.recent, B.running, 'M5', x.ranges, B.after.chart.left, x.smc), adx: sim.adxAt(T, B.running), rsi, flow };
  return { model, B, board: { ...model, chart: app.chartOf(x.done.map(bare), B.running, 'M5', x.ranges, B.after.chart.left, x.smc) } };
}
/** A picture on a canvas; returns drawPip's layout and the frame. */
export function draw(cv, model, w, shape = '16:9') { const f = frameOf(shape, w); cv.width = f.width; cv.height = f.height; return { f, L: app.drawPip(cv.getContext('2d'), model, { width: f.width, height: f.height, radius: f.radius, base: f.base }) }; }
export { app };
