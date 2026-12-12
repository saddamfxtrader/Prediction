import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SESSIONS, OVERLAP, QUIET, WEEKEND, zonedParts, zonedTime, sessionInstances, overlapInstances, sessionState, sessionDay,
  clockText, leftText,
} from '../src/session/tradingSessions.js';
import { icon } from '../src/ui/icons.js';

const H = 3_600_000, M = 60_000, DAY = 24 * H;
const at = (iso) => Date.parse(iso);
const hoursOf = (x) => (x.end - x.start) / H;

test('the three sessions in their own cities\' time, with their volatility and activity', () => {
  assert.deepEqual(SESSIONS.map((s) => [s.id, s.tz, s.open.join(':'), s.close.join(':'), s.vol]), [
    ['asia', 'Asia/Tokyo', '9:0', '18:0', 'Low'],
    ['london', 'Europe/London', '8:0', '17:0', 'Medium–High'],
    ['ny', 'America/New_York', '8:0', '17:0', 'High'],
  ]);
  assert.deepEqual(OVERLAP.of, ['london', 'ny']);
  assert.equal(OVERLAP.vol, 'Highest');
  assert.deepEqual([...SESSIONS, OVERLAP].map((s) => s.level), [1, 2, 3, 4]);
  assert.equal(QUIET.name, 'Off-session / Quiet');
  assert.equal(WEEKEND.name, 'Weekend – low liquidity');
  for (const s of [...SESSIONS, OVERLAP, QUIET, WEEKEND]) assert.match(icon(s.icon), /<(path|rect|circle)/, s.icon);
});

test('zoned time follows summer time by itself (no fixed UTC hours)', () => {
  // London: GMT until 29 Mar 2026, then BST; New York: EST until 8 Mar 2026, then EDT; Tokyo: no DST
  assert.equal(zonedTime(2026, 3, 27, 8, 0, 'Europe/London'), at('2026-03-27T08:00:00Z'));
  assert.equal(zonedTime(2026, 3, 30, 8, 0, 'Europe/London'), at('2026-03-30T07:00:00Z'));
  assert.equal(zonedTime(2026, 3, 6, 8, 0, 'America/New_York'), at('2026-03-06T13:00:00Z'));
  assert.equal(zonedTime(2026, 3, 9, 8, 0, 'America/New_York'), at('2026-03-09T12:00:00Z'));
  assert.equal(zonedTime(2026, 7, 1, 9, 0, 'Asia/Tokyo'), at('2026-07-01T00:00:00Z'));
  assert.equal(zonedTime(2026, 1, 5, 9, 0, 'Asia/Tokyo'), at('2026-01-05T00:00:00Z'));
  // autumn: London back to GMT on 25 Oct, New York back to EST on 1 Nov
  assert.equal(zonedTime(2026, 10, 26, 17, 0, 'Europe/London'), at('2026-10-26T17:00:00Z'));
  assert.equal(zonedTime(2026, 10, 30, 8, 0, 'America/New_York'), at('2026-10-30T12:00:00Z'));
  assert.equal(zonedTime(2026, 11, 2, 8, 0, 'America/New_York'), at('2026-11-02T13:00:00Z'));
  // the skipped spring hour comes out an hour later; a repeated autumn hour still reads right
  assert.equal(zonedTime(2026, 3, 29, 1, 30, 'Europe/London'), at('2026-03-29T01:30:00Z'));
  const twice = zonedTime(2026, 10, 25, 1, 30, 'Europe/London');
  assert.deepEqual([zonedParts(twice, 'Europe/London').h, zonedParts(twice, 'Europe/London').mi], [1, 30]);
  // a day past the month's end rolls over; the parts give the weekday of the zone's date
  assert.equal(zonedTime(2026, 1, 32, 0, 0, 'UTC'), at('2026-02-01T00:00:00Z'));
  assert.deepEqual(zonedParts(at('2026-12-13T23:30:00Z'), 'Asia/Tokyo'), { y: 2026, m: 12, d: 14, h: 8, mi: 30, s: 0, wd: 1 });
});

test('sessions open Monday to Friday by their own city\'s date; the overlap is London and New York both open', () => {
  const week = sessionInstances(at('2026-12-07T00:00:00Z') - DAY, at('2026-12-14T00:00:00Z') + DAY);
  for (const s of SESSIONS) {
    const own = week.filter((x) => x.id === s.id);
    assert.ok(own.every((x) => x.wd >= 1 && x.wd <= 5), s.id);
    assert.ok(own.every((x) => hoursOf(x) === 9), s.id);
    assert.equal(own.filter((x) => x.start >= at('2026-12-06T12:00:00Z') && x.start < at('2026-12-13T12:00:00Z')).length, 5, s.id);
  }
  // the Monday Tokyo open is Sunday evening in New York: by Tokyo's date it is Monday
  const mon = week.find((x) => x.id === 'asia' && x.start === at('2026-12-14T00:00:00Z'));
  assert.equal(mon.wd, 1);
  assert.equal(zonedParts(mon.start, 'America/New_York').wd, 0);
  // in order of their start
  for (let i = 1; i < week.length; i++) assert.ok(week[i - 1].start <= week[i].start);
  // overlap: 4 hours most of the year, 5 hours while only the US is on summer time
  const overlapOn = (iso) => overlapInstances(sessionInstances(at(iso), at(iso) + DAY)).find((x) => x.start >= at(iso));
  assert.equal(hoursOf(overlapOn('2026-03-03T00:00:00Z')), 4);
  assert.equal(overlapOn('2026-03-03T00:00:00Z').start, at('2026-03-03T13:00:00Z'));
  assert.equal(hoursOf(overlapOn('2026-03-10T00:00:00Z')), 5); // NY on EDT, London still GMT
  assert.equal(overlapOn('2026-03-10T00:00:00Z').start, at('2026-03-10T12:00:00Z'));
  assert.equal(hoursOf(overlapOn('2026-04-01T00:00:00Z')), 4);
  assert.equal(overlapOn('2026-04-01T00:00:00Z').end, at('2026-04-01T16:00:00Z')); // London 17:00 BST
  assert.equal(hoursOf(overlapOn('2026-10-27T00:00:00Z')), 5); // London on GMT, NY still EDT
  assert.equal(overlapOn('2026-12-09T00:00:00Z').start, at('2026-12-09T13:00:00Z'));
});

test('state now: overlap, one session, two sessions, off-session, weekend', () => {
  // Wednesday 9 Dec 2026, 14:38:20 UTC: London (08–17 UTC) and New York (13–22 UTC) both open
  let st = sessionState(at('2026-12-09T14:38:20Z'));
  assert.equal(st.kind, 'overlap');
  assert.equal(st.info, OVERLAP);
  assert.deepEqual(st.open, { asia: false, london: true, ny: true });
  assert.deepEqual([st.start, st.end], [at('2026-12-09T13:00:00Z'), at('2026-12-09T17:00:00Z')]);
  assert.equal(st.left, 2 * H + 21 * M + 40_000);
  assert.ok(Math.abs(st.progress - (98 + 20 / 60) / 240) < 1e-9);

  // after London closes: New York alone, until its own close
  st = sessionState(at('2026-12-09T18:00:00Z'));
  assert.deepEqual([st.kind, st.info.id, st.end], ['session', 'ny', at('2026-12-09T22:00:00Z')]);
  // Tokyo alone
  st = sessionState(at('2026-12-09T03:00:00Z'));
  assert.deepEqual([st.kind, st.info.id, st.progress], ['session', 'asia', 1 / 3]);
  // Tokyo and London both open (no overlap of note): London, the busier, leads; both are open
  st = sessionState(at('2026-12-09T08:30:00Z'));
  assert.deepEqual([st.kind, st.info.id], ['session', 'london']);
  assert.deepEqual(st.open, { asia: true, london: true, ny: false });

  // a weekday gap: off-session, quiet, until Tokyo opens
  st = sessionState(at('2026-12-09T22:30:00Z'));
  assert.equal(st.kind, 'off');
  assert.equal(st.info, QUIET);
  assert.deepEqual([st.start, st.end], [at('2026-12-09T22:00:00Z'), at('2026-12-10T00:00:00Z')]);
  assert.equal(st.next.id, 'asia');
  assert.equal(st.left, 90 * M);
  assert.deepEqual(st.open, { asia: false, london: false, ny: false });

  // the weekend: from the Friday New York close to the Monday Tokyo open
  const fridayClose = at('2026-12-11T22:00:00Z'), mondayOpen = at('2026-12-14T00:00:00Z');
  assert.equal(sessionState(fridayClose - 1).info.id, 'ny');
  for (const t of [fridayClose, at('2026-12-12T12:00:00Z'), at('2026-12-13T23:59:59Z'), mondayOpen - 1]) {
    st = sessionState(t);
    assert.equal(st.kind, 'weekend', new Date(t).toISOString());
    assert.equal(st.info, WEEKEND);
    assert.deepEqual([st.start, st.end, st.next.id], [fridayClose, mondayOpen, 'asia']);
  }
  st = sessionState(mondayOpen);
  assert.deepEqual([st.kind, st.info.id, st.progress], ['session', 'asia', 0]);
  // a Thursday-night gap is not the weekend
  assert.equal(sessionState(at('2026-12-10T23:00:00Z')).kind, 'off');
});

test('the state is the same for every viewer: only the displayed times move', () => {
  const t = at('2026-12-13T23:30:00Z'); // Sunday 18:30 in New York, Monday 08:30 in Tokyo
  assert.equal(sessionState(t).kind, 'weekend');
  assert.equal(sessionState(t + 31 * M).kind, 'session'); // Tokyo opened at 09:00 Monday its time
  assert.equal(clockText(at('2026-12-14T00:00:00Z'), 'America/New_York'), '19:00');
  assert.equal(clockText(at('2026-12-14T00:00:00Z'), 'Asia/Dhaka'), '06:00');
  assert.equal(clockText(at('2026-12-14T00:00:00Z'), 'Asia/Dhaka', true), 'Mon 06:00');
  assert.equal(clockText(at('2026-12-12T04:05:00Z'), 'UTC', true), 'Sat 04:05');
});

test('the local day as a 24-hour axis: lanes, overlap and ticks in the viewer\'s time', () => {
  // Dhaka (UTC+6, no DST), Wednesday 9 Dec 2026
  let d = sessionDay(at('2026-12-09T14:38:20Z'), 'Asia/Dhaka');
  assert.equal(d.end - d.start, DAY);
  assert.equal(d.start, at('2026-12-08T18:00:00Z'));
  assert.deepEqual(d.lanes.map((l) => l.hours), ['06:00–15:00', '14:00–23:00', '19:00–04:00']);
  const hr = (x) => Math.round(x * 24 * 1000) / 1000;
  const parts = Object.fromEntries(d.lanes.map((l) => [l.id, l.parts.map((p) => [hr(p.x0), hr(p.x1)])]));
  assert.deepEqual(parts.asia, [[6, 15]]);
  assert.deepEqual(parts.london, [[14, 23]]);
  assert.deepEqual(parts.ny, [[0, 4], [19, 24]]); // Tuesday's session runs past midnight
  assert.deepEqual(d.overlaps.map((p) => [hr(p.x0), hr(p.x1)]), [[19, 23]]);
  assert.equal(d.overlapHours, '19:00–23:00');
  assert.deepEqual(d.ticks.map((x) => [x.h, x.x]), [[0, 0], [6, 0.25], [12, 0.5], [18, 0.75], [24, 1]]);
  assert.ok(Math.abs(d.x(at('2026-12-09T14:38:20Z')) - (20 + 38 / 60 + 20 / 3600) / 24) < 1e-12);

  // a New York viewer in summer: their own session 08:00–17:00, London 03:00–12:00
  d = sessionDay(at('2026-07-08T15:00:00Z'), 'America/New_York');
  assert.deepEqual(d.lanes.map((l) => l.hours), ['20:00–05:00', '03:00–12:00', '08:00–17:00']);
  assert.equal(d.overlapHours, '08:00–12:00');

  // Saturday in Dhaka: only Friday's New York session runs into it; the next ones are shown by their hours
  d = sessionDay(at('2026-12-12T12:00:00Z'), 'Asia/Dhaka');
  assert.deepEqual(d.lanes.map((l) => l.parts.length), [0, 0, 1]);
  assert.deepEqual(d.overlaps, []);
  assert.deepEqual(d.lanes.map((l) => l.hours), ['06:00–15:00', '14:00–23:00', '19:00–04:00']);

  // a 23-hour day (London, clocks go forward): the ticks fall where the clock reads 06, 12, 18
  d = sessionDay(at('2026-03-29T12:00:00Z'), 'Europe/London');
  assert.equal(d.end - d.start, 23 * H);
  assert.deepEqual(d.ticks.map((x) => Math.round(x.x * 23 * 1000) / 1000), [0, 5, 11, 17, 23]);
  // a 25-hour day (clocks go back)
  d = sessionDay(at('2026-10-25T12:00:00Z'), 'Europe/London');
  assert.equal(d.end - d.start, 25 * H);
});

test('time left, short', () => {
  assert.deepEqual([2 * DAY + 4 * H + 5 * M, 65 * M, 12 * M + 30_000, 45_000, 0, -5].map(leftText),
    ['2d 4h', '1h 05m', '12m 30s', '45s', '0s', '0s']);
  assert.equal(leftText(NaN), '');
});
