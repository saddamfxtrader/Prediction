/*
 * The README's pictures of the key level's label on its line and of the ranges, drawn by the app's own code (src/) on real BTC/USDT candles the repository
 * has (mockups/doubles/data/candles.json), every value from the app's own engines, nothing set by hand:
 *   docs/pip-levels.png         the whole floating window, wide and tall, at one moment
 *   docs/pip-levels-states.png  the label as it stands at other moments: its states, one to three dots, on its line, under the rows, off the scale
 *   docs/pip-trendline-rows.png the whole window with the M1 and M15 rows under the volatility's
 *   docs/pip-range.png          the whole window, wide and tall, with ranges: the one that runs and broken ones
 *   docs/pip-range-rows.png     the same with the rows of M1's and M15's ranges: one that runs, one that broke
 *   docs/pip-row-lean.png       the same with the arrow and the % before each of the four rows' M1 / M15 (the pictures above are drawn without them)
 *
 *   node mockups/level-label/tools/docs.mjs          (--list: the moments to choose from)
 */
import fs from 'node:fs';
import path from 'node:path';
import { start } from '../../tools/serve.mjs';

const LIST = process.argv.includes('--list');
/** The moments (UTC) shown. */
const WHOLE = '2026-12-16T11:02', ROWS = '2026-12-19T07:17', RANGE = '2026-12-15T17:59', RANGE_ROWS = '2026-12-16T12:13', LEAN = '2026-12-19T07:17';
const STATES = [
  ['2026-12-16T18:11', 'APPROACH: two dots'], ['2026-12-18T19:41', 'SWEPT: three dots'], ['2026-12-16T19:17', 'BROKEN: a faint dotted line'], ['2026-12-15T14:08', 'RETEST: a broken one the price is back at'],
  ['2026-12-15T12:29', 'far above the candles: at the top, with an arrow'], ['2026-12-16T07:11', 'far below the candles: at the bottom, with an arrow'],
];

const { browser, url, root, close } = await start();
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('pageerror', (e) => { console.error('pageerror', e.message); process.exitCode = 1; });
  await page.goto(`${url}/mockups/doubles/data/candles.json`);
  const out = await page.evaluate(async ({ base, LIST, WHOLE, ROWS, RANGE, RANGE_ROWS, LEAN, STATES }) => {
    const at = (f) => import(`${base}/src/${f}`);
    const { drawPip, chartOf, smcOf, trendOf, volOf, statusOf, CORNER_CSS } = await at('ui/pipDraw.js'), { pictureFrame, PIP_ZOOM } = await at('ui/videoPip.js');
    const { buildContext } = await at('session/context.js'), { trendlineHistory } = await at('analyzers/trendlines.js'), { structureOf, shownStructure } = await at('analyzers/structure.js'), { TrendFeed } = await at('data/trendFeed.js');
    const { LevelFeed } = await at('data/levelFeed.js'), { TrendlineFeed } = await at('data/trendlineFeed.js'), { TrendlineRowFeed } = await at('data/trendlineRowFeed.js'), { RangeRowFeed } = await at('data/rangeRowFeed.js'), { RowLeanFeed } = await at('data/rowLeanFeed.js'), { volatilityHistory, volatilityNow, elapsedShare } = await at('analyzers/volatility.js');
    const MS = { M1: 60_000, M5: 300_000, M15: 900_000 }, kept = await (await fetch(`${base}/mockups/doubles/data/candles.json`)).json();
    const C = Object.fromEntries(Object.keys(MS).map((id) => [id, kept[id].map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }))]));
    const finished = (id, now) => C[id].filter((b) => b.t + MS[id] <= now).slice(-999);
    /** The page's model at a time (a whole minute: the running candle is made of the finished M1 candles). */
    const modelAt = (now, lean = false) => {
      const open = Math.floor(now / MS.M5) * MS.M5, done = finished('M5', now), m1 = finished('M1', now), m15 = finished('M15', now), mine = m1.filter((b) => b.t >= open);
      if (!mine.length) return null;
      const running = { t: open, o: mine[0].o, h: Math.max(...mine.map((b) => b.h)), l: Math.min(...mine.map((b) => b.l)), c: mine.at(-1).c };
      const ctx = buildContext({ openTime: open, candles: done }), last = { ...ctx.last, ms: MS.M5 }, smc = { internal: shownStructure(ctx.internal, last), external: shownStructure(ctx.external, last) };
      const structures = { state: { M1: { candles: m1, last: m1.at(-1).t }, M15: { candles: m15, last: m15.at(-1).t } } }, ranges = ctx.range?.ranges ?? [], left = (open + MS.M5 - now) / 1000;
      const { rows, adx } = new TrendFeed({ structures }).value({ now, m5: { history: done, running } }), recent = done.slice(-60);
      const ranged = new RangeRowFeed({ structures, seconds: { bars: new Map() } }), leans = (m) => (lean ? { ...m, rowLean: new RowLeanFeed({ structures, ranges: ranged }).value(m) } : m);
      return leans({ live: true, status: statusOf({ connection: 'live', session: true, synced: true, stale: false }), chart: chartOf(recent, running, 'M5', ranges, left, smc),
        smc: smcOf({ M1: structureOf(m1, MS.M1), M15: structureOf(m15, MS.M15), M5: smc }), trend: trendOf(rows), adx: adx && { ...adx, rows: adx.rows.slice(-recent.length) },
        vol: volOf(volatilityNow(volatilityHistory(done), running, elapsedShare(left * 1000, MS.M5))), level: new LevelFeed({ structures }).value({ now, price: running.c, running, ranges }),
        trendlines: new TrendlineFeed().value({ history: trendlineHistory(done), running }), trendlineRows: new TrendlineRowFeed({ structures, seconds: null }).value({ now }),
        rangeRows: ranged.value({ now }) }); // (a whole minute: M15's running candle is made of M1 candles alone)
    };
    const time = (s) => Date.parse(`${s}:00Z`);
    if (LIST) {
      const rows = [];
      for (let now = C.M1.at(-1).t - 5 * 86_400_000; now < C.M1.at(-1).t; now += 33 * MS.M1) { const m = modelAt(now), L = m?.level, seen = m?.chart.candles.slice(-52), off = L && (L.price > Math.max(...seen.map((b) => b.h)) + L.a ? ' ABOVE' : L.price < Math.min(...seen.map((b) => b.l)) - L.a ? ' BELOW' : ''); if (L) rows.push(`${new Date(now).toISOString().slice(0, 16)} ${L.tags.join('·')} ${L.str} ${L.st}${L.dev ? '?' : ''} ${L.role} ${L.d}${off}  ranges: ${m.chart.ranges.filter((r) => !r.out || r.out.t >= seen[0].t).map((r) => `${r.out ? (r.out.dir > 0 ? 'up' : 'down') : 'RUNS'}${'!'.repeat(r.failed?.length ?? 0)} ${Math.round((100 * (r.hi - r.lo)) / (Math.max(...seen.map((b) => b.h)) - Math.min(...seen.map((b) => b.l))))}%/${Math.round(((r.out?.t ?? now) - r.start) / MS.M5)}`).join(', ')}`); }
      return { rows };
    }
    const picture = (now, aspect, css, lean) => {
      const f = pictureFrame(aspect, 0), cv = Object.assign(document.createElement('canvas'), { width: f.width, height: f.height });
      const L = drawPip(cv.getContext('2d'), modelAt(now, lean), { ...f, radius: (CORNER_CSS * f.width) / css, zoom: PIP_ZOOM });
      return { cv, L };
    };
    await document.fonts.ready;
    const sheet = (w, h) => { const cv = Object.assign(document.createElement('canvas'), { width: w, height: h }), c = cv.getContext('2d'); c.fillStyle = '#0f141c'; c.fillRect(0, 0, w, h); return [cv, c]; };
    const pair = (at, lean) => {
      const wide = picture(time(at), 16 / 9, 300, lean).cv, tall = picture(time(at), 9 / 16, 220, lean).cv, h = 720, w1 = Math.round((wide.width * h) / wide.height), w2 = Math.round((tall.width * h) / tall.height);
      const [both, c] = sheet(w1 + w2 + 60, h + 40); c.imageSmoothingQuality = 'high'; c.drawImage(wide, 20, 20, w1, h); c.drawImage(tall, w1 + 40, 20, w2, h);
      return both.toDataURL();
    };
    const cols = 2, cap = 36, W = 1280, k = 0.75, cells = STATES.map(([iso, what]) => ({ iso, what, ...picture(time(iso), 16 / 9, 300) })), cut = cells.length ? cells[0].L.chart.h + 14 : 0;
    const [states, s] = sheet(cols * W * k + (cols + 1) * 20, Math.ceil(cells.length / cols) * (cut * k + cap + 14) + 20); s.imageSmoothingQuality = 'high';
    cells.forEach(({ iso, what, cv, L }, i) => {
      const x = 20 + (i % cols) * (W * k + 20), y = 14 + Math.floor(i / cols) * (cut * k + cap + 14), top = L.chart.y - 7;
      s.fillStyle = '#e8ecf4'; s.font = '600 19px system-ui, sans-serif'; s.textBaseline = 'middle'; s.fillText(`${what}  ·  ${iso.replace('T', ' ')} UTC`, x, y + cap / 2);
      s.drawImage(cv, 0, top, W, cut, x, y + cap, W * k, cut * k); s.strokeStyle = '#263042'; s.strokeRect(x - 0.5, y + cap - 0.5, W * k + 1, cut * k + 1);
    });
    return { 'pip-levels.png': pair(WHOLE), 'pip-range.png': pair(RANGE), 'pip-range-rows.png': pair(RANGE_ROWS), 'pip-row-lean.png': pair(LEAN, true), 'pip-levels-states.png': cells.length ? states.toDataURL() : null, 'pip-trendline-rows.png': picture(time(ROWS), 16 / 9, 300).cv.toDataURL() };
  }, { base: url, LIST, WHOLE, ROWS, RANGE, RANGE_ROWS, LEAN, STATES });
  if (LIST) console.log(out.rows.join('\n'));
  else for (const [f, png] of Object.entries(out)) if (png) { fs.writeFileSync(path.join(root, 'docs', f), Buffer.from(png.split(',')[1], 'base64')); console.log('wrote', `docs/${f}`); }
} finally {
  await close();
}
