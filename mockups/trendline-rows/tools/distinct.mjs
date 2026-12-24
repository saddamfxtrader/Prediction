/*
 * Two different states must never look the same: every state of a line (both ways) drawn at the phone's true size (a 300 px window at 2.625 pixels a px), the distance the same everywhere so that only
 * the signs tell them apart; for every pair the pixels that differ clearly (48 of 255 or more), as they are and to colour-blind eyes. → data/distinct.json    ROWS_DATA=… node tools/distinct.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { page } from './server.mjs';
const p = await page('<!doctype html><body><script type="module">import * as S from "/mockups/trendline-rows/lib/sample.js"; import * as E from "/mockups/trendline-rows/lib/eyes.js"; Object.assign(window, { S, E, ready: true });</script>');
const out = await p.page.evaluate(() => {
  const states = []; for (const d of [1, -1]) {
    const say = d > 0 ? 'support' : 'resistance';
    for (const [st, n] of [['forming', 2], ['active', 3], ['strong', 4], ['strong', 5]]) for (const live of [null, 'touch', 'pierce', 'break']) for (const fails of [0, 1]) states.push([`${say} ${st} ${n}${live ? ` ${live}?` : ''}${fails ? ' (failed before)' : ''}`, S.line({ d, st, n, live, fails, x: 0.1 * d })]);
    for (const [name, o] of [['broken may fail', { st: 'broken' }], ['broken real', { st: 'broken', sure: true }], ['broken real retest?', { st: 'broken', sure: true, live: 'retest' }], ['retest', { st: 'retest' }]]) for (const fails of [0, 1]) states.push([`${say} ${name}${fails ? ' (failed before)' : ''}`, S.line({ d, fails, x: 0.1 * d, ...o })]);
  }
  states.push(['no line', null], ['not known', undefined]);
  const res = { states: states.length, pairs: (states.length * (states.length - 1)) / 2, letterPx: null }, big = document.createElement('canvas'), small = document.createElement('canvas'), k = (300 * 2.625) / 1280;
  res.letterPx = Math.round(23.7 * k * 10) / 10;
  for (const design of 'ABCDE') {
    const shots = states.map(([, L]) => { S.sample(big, design, { M1: L === undefined ? null : { lines: L ? [L] : [] }, M15: { lines: [] } }, { s: 23.7, wide: 34 }); small.width = Math.round(big.width * k); small.height = Math.round(big.height * k); const c = small.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(big, 0, 0, small.width, small.height); return c.getImageData(0, 0, small.width, small.height).data; });
    res[design] = {};
    for (const eye of ['own', 'protan', 'deutan', 'tritan', 'grey']) {
      const xs = shots.map((d) => E.seen(d, eye === 'own' ? null : eye)), all = [];
      for (let i = 0; i < xs.length; i++) for (let j = 0; j < i; j++) { let n = 0; const a = xs[i], b = xs[j]; for (let q = 0; q < a.length; q += 4) if (Math.abs(a[q] - b[q]) >= 48 || Math.abs(a[q + 1] - b[q + 1]) >= 48 || Math.abs(a[q + 2] - b[q + 2]) >= 48) n++; all.push([n, states[j][0], states[i][0]]); }
      all.sort((x, y) => x[0] - y[0]); res[design][eye] = { least: all[0][0], closest: all.slice(0, 3), under15: all.filter((x) => x[0] < 15).length, median: all[Math.floor(all.length / 2)][0] };
    }
  }
  // the questions of the brief, each: the least difference between two answers to it, everything else the same (its own colours; without any colour)
  const ask = { way: (a, b) => a.d !== b.d && same(a, b, 'd'), strength: (a, b) => a.st !== b.st && !gone(a) && !gone(b) && same(a, b, 'st n'), running: (a, b) => a.live !== b.live && !gone(a) && same(a, b, 'live'), sure: (a, b) => a.st === 'broken' && b.st === 'broken' && a.sure !== b.sure && same(a, b, 'sure'), closed: (a, b) => (a.live === 'break') !== (b.live === 'break') && gone(a) !== gone(b) && !(gone(a) ? a : b).sure && a.d === b.d && a.fails === b.fails, retest: (a, b) => a.st !== b.st && gone(a) && gone(b) && (a.sure && b.sure) && a.d === b.d && a.fails === b.fails, failed: (a, b) => a.fails !== b.fails && same(a, b, 'fails') };
  const gone = (x) => x.st === 'broken' || x.st === 'retest', same = (a, b, but) => ['d', 'st', 'n', 'live', 'sure', 'fails'].every((k) => but.split(' ').includes(k) || a[k] === b[k]);
  for (const design of 'ABCDE') {
    const shots = states.map(([, L]) => { S.sample(big, design, { M1: L === undefined ? null : { lines: L ? [L] : [] }, M15: { lines: [] } }, { s: 23.7, wide: 34 }); small.width = Math.round(big.width * k); small.height = Math.round(big.height * k); const c = small.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.drawImage(big, 0, 0, small.width, small.height); return c.getImageData(0, 0, small.width, small.height).data; }), grey = shots.map((d) => E.seen(d, 'grey'));
    const diff = (a, b) => { let n = 0; for (let q = 0; q < a.length; q += 4) if (Math.abs(a[q] - b[q]) >= 48 || Math.abs(a[q + 1] - b[q + 1]) >= 48 || Math.abs(a[q + 2] - b[q + 2]) >= 48) n++; return n; };
    res[design].asks = {};
    for (const [name, f] of Object.entries(ask)) { let own = Infinity, none = Infinity; for (let i = 0; i < states.length; i++) for (let j = 0; j < i; j++) { const a = states[i][1], b = states[j][1]; if (!a || !b || !f(a, b)) continue; own = Math.min(own, diff(shots[i], shots[j])); none = Math.min(none, diff(grey[i], grey[j])); } res[design].asks[name] = [own, none]; }
    res[design].asks.unknown = [diff(shots.at(-1), shots.at(-2)), diff(grey.at(-1), grey.at(-2))];
  }
  return res;
});
await p.close();
fs.writeFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../data/distinct.json'), JSON.stringify(out, null, 1));
console.log(out.states, 'states', out.pairs, 'pairs, a letter', out.letterPx, 'px'); for (const d of 'ABCDE') console.log(d, JSON.stringify(out[d].asks)); for (const d of 'ABCDE') for (const [e, r] of Object.entries(out[d])) if (e !== 'asks') console.log(d, e.padEnd(7), 'least', r.least, 'under 15 px:', r.under15, 'median', r.median, '|', r.closest.map((x) => `${x[0]}: ${x[1]} / ${x[2]}`).join(' ; '));
