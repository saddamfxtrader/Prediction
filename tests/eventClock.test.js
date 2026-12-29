import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { eventAt, eventsOf, EventClock, EVENT, EVENT_DAYS, EVENT_KINDS } from '../src/analyzers/eventClock.js';
import { eventOf, eventPlace, EVENT_COLORS, EVENT_SIZE } from '../src/ui/eventDraw.js';
import { footStrip, FOOT_END } from '../src/ui/footDraw.js';
import { FOOT } from './footScene.js';
import { drawPip, chartOf, smcOf, COLORS } from '../src/ui/pipDraw.js';
import { pictureFrame, baseAspect, PIP_ZOOM } from '../src/ui/videoPip.js';

/*
 * The Event Risk Clock: the rule (src/analyzers/eventClock.js) and its tile on the picture (src/ui/eventDraw.js, called from src/ui/pipDraw.js), on a fake 2D context that records every call. Without an event near the
 * picture is what it always was, call for call.
 */
const M = 60_000, M5 = 300_000, utc = (s) => Date.parse(`${s}Z`), at = (s, min = 0) => eventAt(utc(s) + min * M), brief = (v) => v && [v.name, v.m, v.hot];

test('the days: real weekdays, in order, none twice, a full year ahead; every one of 2027 has its twelve reports and eight meetings', () => {
  for (const [name, L] of Object.entries(EVENT_DAYS)) { if (!Array.isArray(L)) continue;
    assert.deepEqual([...new Set(L)].sort(), L, name); for (const d of L) { assert.equal(new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10), d); assert.ok(d >= EVENT_DAYS.from && d <= EVENT_DAYS.until, `${name} ${d}`); const w = new Date(`${d}T12:00:00Z`).getUTCDay(); assert.ok(w >= 1 && w <= 5, `${name} ${d}`); if (name !== 'closed') assert.ok(!EVENT_DAYS.closed.includes(d), `${name} on a holiday: ${d}`); }
  }
  for (const k of ['CPI', 'JOBS', 'PPI']) assert.deepEqual(EVENT_DAYS[k].filter((d) => d >= '2027').map((d) => +d.slice(5, 7)), Array.from({ length: 12 }, (_, i) => i + 1), k); assert.equal(EVENT_DAYS.FOMC.filter((d) => d >= '2027').length, 8); assert.equal(EVENT_DAYS.closed.filter((d) => d >= '2027').length, 10);
  assert.ok(EVENT_DAYS.FOMC.every((d) => new Date(`${d}T12:00:00Z`).getUTCDay() === 3), 'the meetings end on Wednesdays');
});

test('New York\'s own time, winter and summer: CPI at 13:30 and 12:30 UTC, the FOMC at 19:00 and 18:00, the opening at 14:30 and 13:30', () => {
  const of = (d) => eventsOf(utc(`${d}T16:00`)).map((e) => `${e.name} ${new Date(e.t).toISOString().slice(11, 16)}`);
  assert.deepEqual(of('2027-01-13'), ['CPI 13:30', 'NYSE 14:30']); assert.deepEqual(of('2027-07-14'), ['CPI 12:30', 'NYSE 13:30']); assert.deepEqual(of('2027-01-27'), ['FOMC 19:00', 'NYSE 14:30']); assert.deepEqual(of('2027-06-09'), ['FOMC 18:00', 'NYSE 13:30']);
  assert.deepEqual(of('2027-03-12'), ['PPI 13:30', 'NYSE 14:30'], 'the last Friday of winter time'); assert.deepEqual(of('2027-03-15'), ['NYSE 13:30'], 'the first Monday of summer time'); assert.deepEqual(of('2027-11-05'), ['JOBS 12:30', 'NYSE 13:30']); assert.deepEqual(of('2027-11-08'), ['NYSE 14:30']);
});

test('the opening: workdays only, not on the exchange\'s holidays; nothing before the list begins or after it ends', () => {
  for (const d of ['2027-01-16', '2027-01-17', ...EVENT_DAYS.closed]) assert.deepEqual(eventsOf(utc(`${d}T15:00`)), [], d); assert.deepEqual(eventsOf(utc('2026-12-28T15:00')).map((e) => e.name), ['NYSE']); assert.equal(eventsOf(utc('2027-12-31T15:00')).length, 1);
  for (const d of ['2026-11-30', '2028-01-03', '2030-06-05']) assert.deepEqual(eventsOf(utc(`${d}T15:00`)), [], d);
});

test('a report: from 30 minutes before to 60 after; whole minutes; hot from 15 before to 20 after; NOW is its first minute', () => {
  const T = '2027-02-11T13:30'; assert.equal(at(T, -30.01), null); assert.deepEqual(brief(at(T, -30)), ['CPI', 30, false]); assert.deepEqual(brief(at(T, -29.5)), ['CPI', 30, false]); assert.deepEqual(brief(at(T, -24.99)), ['CPI', 25, false]);
  assert.deepEqual(brief(at(T, -15.01)), ['CPI', 16, false]); assert.deepEqual(brief(at(T, -15)), ['CPI', 15, true]); assert.deepEqual(brief(at(T, -0.01)), ['CPI', 1, true]); assert.deepEqual(brief(at(T)), ['CPI', 0, true]); assert.ok(Object.is(at(T).m, 0)); assert.deepEqual(brief(at(T, 0.99)), ['CPI', 0, true]); assert.deepEqual(brief(at(T, 1)), ['CPI', -1, true]);
  assert.deepEqual(brief(at(T, 19.9)), ['CPI', -19, true]); assert.deepEqual(brief(at(T, 20)), ['CPI', -20, false]); assert.deepEqual(brief(at(T, 59.9)), ['CPI', -59, false]); assert.deepEqual(brief(at(T, 60)), ['NYSE', 0, false], 'then the opening, which is just then');
  const L = Array.from({ length: 90 }, (_, i) => at(T, i - 30).left); assert.equal(L[0], 1); assert.ok(Math.abs(L[29] - 1 / 30) < 1e-9); assert.equal(L[30], 1); assert.ok(Math.abs(L[89] - 1 / 60) < 1e-9); assert.ok(L.every((x) => x > 0 && x <= 1));
});

test('the FOMC until 90 minutes after, hot until 50: its press conference begins at 30; the opening: never hot, and only when no strong one is shown', () => {
  const T = '2027-06-09T18:00'; assert.deepEqual(brief(at(T, 49.9)), ['FOMC', -49, true]); assert.deepEqual(brief(at(T, 50)), ['FOMC', -50, false]); assert.deepEqual(brief(at(T, 89.9)), ['FOMC', -89, false]); assert.equal(at(T, 90), null);
  const N = '2027-06-08T13:30'; for (let m = -30; m < 60; m += 1) { const v = at(N, m); assert.equal(v.name, 'NYSE'); assert.equal(v.hot, false); assert.equal(v.strong, false); } assert.equal(at(N, -31), null); assert.equal(at(N, 60), null);
  assert.deepEqual(brief(at('2027-07-14T13:15')), ['CPI', -45, false], 'the opening is nearer, the report is the strong one'); const two = [{ name: 'CPI', t: 0 }, { name: 'FOMC', t: 40 * M }]; assert.equal(eventAt(15 * M, two).name, 'CPI'); assert.equal(eventAt(25 * M, two).name, 'FOMC'); assert.equal(eventAt(0, []), null);
});

test('the clock of a running page says what a fresh one says, at every minute of a week; not live: nothing; the list is looked up once an hour', () => {
  const run = { t: utc('2027-01-11T00:00') }, clock = new EventClock({ now: () => run.t }); let shown = 0, lists = new Set();
  for (; run.t < utc('2027-01-18T00:00'); run.t += M) { const v = clock.value({ live: true }); assert.deepEqual(v, eventAt(run.t)); if (v) shown++; lists.add(clock.events); } assert.equal(lists.size, 7 * 24); assert.ok(shown > 5 * 90 && shown < 5 * 90 + 3 * 90, `${shown} minutes`);
  run.t = utc('2027-01-13T13:20'); assert.deepEqual(brief(clock.value({ live: true })), ['CPI', 10, true]); assert.equal(clock.value({ live: false }), null); assert.equal(clock.value(), null);
});

// ---- the picture
const STATE = ['font', 'fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha', 'textAlign', 'textBaseline', 'lineCap'];
function recorder() {
  const calls = [], stack = []; const c = { font: '10px sans-serif', fillStyle: '', strokeStyle: '', lineWidth: 1, globalAlpha: 1, textAlign: 'left', textBaseline: 'alphabetic', lineCap: 'butt', calls, stack, size() { return parseFloat(/([\d.]+)px/.exec(this.font)[1]); }, measureText(s) { return { width: String(s).length * 0.6 * this.size() }; } };
  c.save = () => { stack.push(STATE.map((k) => c[k])); calls.push(['save']); }; c.restore = () => { stack.pop().forEach((v, i) => { c[STATE[i]] = v; }); calls.push(['restore']); };
  for (const n of ['fillRect', 'fill']) c[n] = (...a) => { calls.push([n, ...a, c.fillStyle]); }; c.fillText = (s, x, y) => { calls.push(['fillText', String(s), x, y, c.fillStyle, c.size()]); }; for (const n of ['stroke', 'strokeRect', 'strokeText']) c[n] = (...a) => { calls.push([n, ...a, c.strokeStyle]); };
  for (const n of ['beginPath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'rect', 'closePath', 'clip', 'setTransform', 'setLineDash', 'clearRect', 'quadraticCurveTo']) c[n] = (...a) => { calls.push([n, ...a]); }; return c;
}
const C = Array.from({ length: 130 }, (_, i) => { const o = 60_000 + 200 * Math.sin(i / 7), c = 60_000 + 200 * Math.sin((i + 1) / 7); return { t: i * M5, o, h: Math.max(o, c) + 20, l: Math.min(o, c) - 20, c }; }), SHAPES = [16 / 9, 2.39, 1.48, 1.2, 0.96, 0.75, 9 / 16, 1 / 2.39];
const KEY = { price: 60_150, role: 'RES', tags: ['PDL', 'ASL', 'R1K'], str: 2, st: 'APPROACH', dev: false, d: 0.8, a: 60 }, model = (o = {}, live = true) => ({ live, status: live ? 'live' : 'offline', chart: chartOf(C.slice(0, -1), C.at(-1), 'M5', [], 200, null), smc: smcOf(null), vol: null, rsi: null, flow: null, level: KEY, midline: null, market: null, move: null, foot: null, absorb: null, ...o });
/** The floating window's own picture in every shape it takes (with its two engine lines), and the page's chart on a phone (view). */
const draw = (m, aspect = 16 / 9, view) => { const f = view ? { width: 1040, height: 1383, base: 1383, view } : { ...pictureFrame(baseAspect(aspect, 2), 2), zoom: PIP_ZOOM }, c = recorder(), L = drawPip(c, m, { ...f, radius: view ? 26 : 60 }); assert.equal(c.stack.length, 0); for (const [n, ...a] of c.calls) for (const x of a) if (typeof x === 'number') assert.ok(Number.isFinite(x), n); return { calls: c.calls, L, width: f.width, c }; };
const ALL = [...SHAPES.map((a) => [a, undefined]), [1, {}]], ev = (name, m, o = {}) => ({ name, strong: name !== 'NYSE', m, hot: false, left: 0.5, ...o });
/** What a picture draws more than another: its calls without those of the other, in their order. */
const more = (a, b) => { let i = 0, j = 0; const out = []; for (; i < a.length; i++) { if (j < b.length && JSON.stringify(a[i]) === JSON.stringify(b[j])) j++; else out.push(a[i]); } assert.equal(j, b.length, 'all of the other picture is there, in its order'); return out; };

const withFoot = (o, live) => model({ foot: FOOT, vol: { level: 2, trend: 0, spike: false }, ...o }, live);

test('without an event (none, not known, not whole, too far, not live) the picture is what it was, call for call', () => {
  for (const [aspect, view] of ALL) for (const make of [model, withFoot]) {
    const was = draw(make(), aspect, view).calls; for (const event of [undefined, null, 5, 'CPI', {}, [], ev('GDP', 5), ev('toString', 5), ev('CPI', 31), ev('CPI', -60), ev('FOMC', -90), ev('CPI', 2.5), ev('CPI', NaN), ev('CPI', 5, { left: 2 }), ev('CPI', 5, { left: undefined })]) assert.deepEqual(draw(make({ event }), aspect, view).calls, was);
    assert.deepEqual(draw(make({ event: ev('CPI', 5) }, false), aspect, view).calls, draw(make({}, false), aspect, view).calls);
  }
  assert.deepEqual(eventOf(ev('NYSE', 5, { hot: true })), ev('NYSE', 5), 'the opening is never hot'); assert.equal(eventOf(ev('FOMC', -89)).m, -89);
});

test('the tile: the name and the minutes, in the strip left of the candles under the Footprint; everything else of the picture is as it was, in its order', () => {
  for (const [aspect, view] of ALL) for (const [e, said] of [[ev('CPI', 25), ['CPI', '25']], [ev('JOBS', 3, { hot: true, left: 0.1 }), ['JOBS', '3']], [ev('PPI', 0, { hot: true, left: 1 }), ['PPI', 'NOW']], [ev('FOMC', -72), ['FOMC', '+72']], [ev('NYSE', 9), ['NYSE', '9']]]) {
    const a = draw(withFoot({ event: e }), aspect, view), own = more(a.calls, draw(withFoot(), aspect, view).calls), words = own.filter((k) => k[0] === 'fillText'), ink = e.strong ? EVENT_COLORS.strong : EVENT_COLORS.lesser, where = `${aspect} ${e.name}`, line = a.L.line;
    assert.deepEqual(words.map((k) => k[1]), said, where); assert.ok(words.every((k) => k[4] === (e.hot ? EVENT_COLORS.dark : ink)), where); assert.deepEqual(own.filter((k) => k[0] === 'fill').map((k) => k[1]), [e.hot ? ink : EVENT_COLORS.plate], where); assert.equal(own.filter((k) => k[0] === 'stroke').length, e.hot ? 0 : 1, where);
    const xs = own.flatMap((k) => (k[0] === 'moveTo' || k[0] === 'lineTo' ? [k[1]] : k[0] === 'fillRect' ? [k[1], k[1] + k[3]] : [])), ys = own.flatMap((k) => (k[0] === 'moveTo' || k[0] === 'lineTo' ? [k[2]] : [])); assert.ok(Math.min(...xs) >= 0 && Math.max(...xs) <= footStrip(line) + 1e-6, `${where}: inside the strip`);
    const last = draw(withFoot(), aspect, view).calls.filter((k) => k[0] === 'fillText' && k[1] === '%' && k[2] < footStrip(line)).at(-1); if (last) assert.ok(Math.min(...ys) > last[3], `${where}: under the Footprint's shares`);
    for (const k of words) { const wide = k[1].length * 0.6 * k[5]; assert.ok(k[2] - wide / 2 >= 0 && k[2] + wide / 2 <= footStrip(line) + 1e-6, `${where} ${k[1]}`); }
  }
});

test('a chart too low for the tile, or without the strip: a plate in one line after the volatility\'s row, and the words keep clear of it', () => {
  const m = (_, s, size) => s.length * 0.6 * size, box = (h, x = 40) => ({ area: { x, y: 10, w: 900, h }, line: 40, vol: { x1: 200, y: 30 } });
  const low = eventPlace(null, ev('CPI', 25), box(160), m), high = eventPlace(null, ev('CPI', 25), box(400), m), bare = eventPlace(null, ev('CPI', 25), box(400, 10), m); assert.equal(high.tile, true); assert.ok(high.y1 <= 410 && high.x1 < 40); for (const q of [low, bare]) { assert.equal(q.tile, false); assert.ok(q.x0 > 200 && q.x1 > q.x0); assert.equal((q.y0 + q.y1) / 2, 30); }
  const full = FOOT_END + EVENT_SIZE.gap + EVENT_SIZE.tile, under = (lines, lower = 0) => eventPlace(null, ev('CPI', 25), { ...box(40 * lines), lower }, m), whole = under(full); assert.equal(whole.k, 1); // with less room: smaller, down to a part, in the middle of the strip and never out of the box; then the plate
  for (const lower of [0, 0.44]) for (const part of [0.95, 0.8, 0.61]) { const q = under(FOOT_END + lower + part * (EVENT_SIZE.gap + EVENT_SIZE.tile), lower); assert.equal(q.tile, true); assert.ok(Math.abs(q.k - part) < 1e-6 && Math.abs(q.y1 - q.y0 - part * (whole.y1 - whole.y0)) < 1e-4 && Math.abs(q.x0 + q.x1 - whole.x0 - whole.x1) < 1e-6); assert.ok(q.y0 > 10 + 40 * (FOOT_END + lower) && q.y1 <= 10 + 40 * (FOOT_END + lower + part * (EVENT_SIZE.gap + EVENT_SIZE.tile)) + 1e-3); } assert.equal(under(FOOT_END + 0.59 * (EVENT_SIZE.gap + EVENT_SIZE.tile)).tile, false);
  const wide = (o, level) => { const c = recorder(), L = drawPip(c, withFoot({ whale: null, ...o, level }) /* (the Whale Tracker's row always stands there) */, { width: 1200, height: 644, radius: 10, base: 644, view: { offset: 0 } }); return { calls: c.calls, L }; }, said = (r) => r.calls.filter((k) => k[0] === 'fillText'), e = ev('CPI', 25);
  const r = wide({ event: e }, null), own = more(r.calls, wide({}, null).calls).filter((k) => k[0] === 'fillText'); assert.deepEqual(own.map((k) => k[1]), ['CPI', '25m']); assert.ok(own[0][2] > footStrip(r.L.line));
  for (const price of [60_100, 60_180, 60_220, 60_240]) { const q = wide({ event: e }, { ...KEY, price }), plate = said(q).filter((k) => ['CPI', '25m'].includes(k[1])), tab = said(q).find((k) => k[1].startsWith('PDL')); assert.equal(plate.length, 2); assert.ok(tab); const x1 = plate[1][2] + 3 * 0.6 * plate[1][5]; assert.ok(Math.abs(tab[3] - plate[0][3]) >= 0.5 * (tab[5] + plate[0][5]) || tab[2] >= x1, `${price}`); }
});

test('its colours are of no side; one clock in the app, no request, no timer, no sound; its files are in the offline shell', () => {
  for (const x of Object.values(EVENT_COLORS)) assert.ok(![COLORS.bull, COLORS.bear].includes(x)); assert.deepEqual(Object.keys(EVENT_KINDS), ['CPI', 'JOBS', 'PPI', 'FOMC', 'NYSE']); assert.deepEqual({ ...EVENT }, { before: 30, after: 60, hotBefore: 15, hotAfter: 20 });
  const file = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'), bare = (f) => file(f).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ''), main = file('src/main.js'), sw = file('sw.js'); assert.equal(main.match(/new EventClock\(/g).length, 1); assert.match(main, /new EventClock\(\{ now: \(\) => market\.now\(\) \}\)/, 'the exchange\'s time');
  for (const f of ['src/analyzers/eventClock.js', 'src/ui/eventDraw.js']) { assert.ok(sw.includes(`'./${f}'`)); assert.doesNotMatch(bare(f), /fetch|https?:|WebSocket|XMLHttp|localStorage|indexedDB|Audio|Speaker|setInterval|setTimeout|Math\.random/, f); for (const [, from] of file(f).matchAll(/from '([^']+)'/g)) assert.match(from, /^\.\.?\//); }
});
