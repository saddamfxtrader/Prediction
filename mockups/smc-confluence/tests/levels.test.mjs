/* The draft's own fair value gaps of M15 against the app's (zonesOf in src/analyzers/levels.js, locked, read only): the same open ones, born at the same moment, as long as the draft keeps them (five days, §7; the app's key level forgets a zone after three). Real candles, from before 14 July 2026. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { zonesOf } from '../../../src/analyzers/levels.js';
import { atrSeries } from '../../../src/analyzers/range.js';
import { candles, lightWorld, windowAt } from '../lib/data.mjs';
import { MS, SMC } from '../lib/smcContext.mjs';
test('the open gaps of M15 are those of the app', () => {
  const all = candles(Date.UTC(2026, 1, 1), Date.UTC(2026, 5, 1)); let moments = 0, seen = 0; const bad = [];
  for (let T = Date.UTC(2026, 1, 20); T < Date.UTC(2026, 5, 1); T += 13 * 3600e3 + 15 * 60e3) {
    const w = windowAt({ ...all, eth: null, days: null }, T), from = T - SMC.life.M15, app = zonesOf(w.m15, atrSeries(w.m15)).filter((z) => z.tag === 'FVG' && z.born > from).map((z) => `${-z.side} ${z.price} ${z.born}`).sort();
    const own = lightWorld(w).zones.M15.filter((z) => z.kind === 'FVG' && !z.implied && z.born <= T && z.born > from && !(z.badAt <= T)).map((z) => `${z.side} ${z.side > 0 ? z.hi : z.lo} ${z.born}`).sort();
    moments++; seen += app.length; if (app.join() !== own.join()) bad.push({ T: new Date(T).toISOString(), app: app.filter((x) => !own.includes(x)), own: own.filter((x) => !app.includes(x)) });
  }
  assert.ok(moments > 50 && seen > 300, `${moments} ${seen}`); assert.deepEqual(bad.slice(0, 3), [], `${bad.length} of ${moments}`);
});
