/* What the mockup has in the app's place, for the picture tools (mockups/lean-meter/tools/): the two files of the tiles, the model with the key level in it again, and the label a hair higher, clear of SMC's words right under the chart. */
const once = (a, b) => (s) => { if (s.split(a).length !== 2) throw new Error(`not there once: ${a}`); return s.replace(a, b); }, both = (f, g) => (s) => g(f(s));
/** The app with the key level's line, label, wall and tiles as they were (M1, M5 and M15): its own drawing code. */
export const BEFORE = { '/src/main.js': once('return { live, status, chart: chartOf(', 'return { level, absorb: said.absorb, touch: said.touch, breaks: said.breaks, live, status, chart: chartOf(') };
/** The same with the tiles from M1 to H4. */
export const NOW = {
  '/src/main.js': both(BEFORE['/src/main.js'], once('new AbsorbFeed({ structures, now', 'new AbsorbFeed({ structures, times: timesFeed, now')),
  '/src/data/absorbFeed.js': 'mockups/key-line/lib/absorbFeed.js', '/src/ui/absorbDraw.js': 'mockups/key-line/lib/absorbDraw.js',
  '/src/ui/pipDraw.js': both(once('levelTab(c, LV, lvAt, { y: py(LV.price), area, right', 'levelTab(c, LV, lvAt, { y: py(LV.price), area: ex.meter && SM ? { ...area, h: area.h - 0.16 * line } : area, right'),
    once('absorbPlace(c, ex.absorb, { tab, area, right', 'absorbPlace(c, ex.absorb, { tab, area: ex.meter && SM ? { ...area, h: area.h - 0.06 * line } : area, right')),
};
