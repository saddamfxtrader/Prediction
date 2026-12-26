import { zonedParts, zonedTime } from '../session/tradingSessions.js';

/*
 * The Event Risk Clock: whether an event is near at whose known time price goes clearly farther than usual. It says when, never which way, and it is not a chance to win.
 *  - Only what passed its test (mockups/event-clock/README.md): how far price goes in the 15 minutes after it, times the usual of the same New York time on other days, on BTCUSDT of 2024 and 2025, then looked at once on
 *    1 January to 13 July 2026: CPI 3.5 (2.0), the jobs report 2.6 (2.1), PPI 2.5 (1.7), the FOMC's decision 2.7 (5.0) and its press conference 1.8 (1.4), New York's stock market opening 1.6 (1.6).
 *    Funding (1.0) and the options' expiry (1.1; the month's last 1.4) did not pass and are not here.
 *  - Shown from 30 minutes before until 60 minutes after (there the market is about as usual again); the FOMC until 90: its press conference begins half an hour after the decision.
 *  - `hot`: from 15 minutes before, when the Expected Move's 15 minutes begin to hold the event, until 20 minutes after it (after the press conference): over about two times the usual. The opening, which is every workday's, never is.
 *  - One at a time: a report or the FOMC before the opening, then the nearer one.
 * The days are the published ones, none is worked out: until EVENT_DAYS.until, after it nothing is shown. No request: they are in here and need the next year's once a year. A day moved by its publisher must be changed here.
 *   CPI, JOBS, PPI: the OMB's "Schedule of Release Dates for Principal Federal Economic Indicators for 2027", the same as the Bureau of Labor Statistics' calendar, 08:30; December 2026: FRED's release calendar.
 *   FOMC: federalreserve.gov, the meeting's second day, 14:00. closed: the New York Stock Exchange's holidays (nyse.com), it opens at 09:30.
 */
export const EVENT_DAYS = Object.freeze({
  from: '2026-12-01', until: '2027-12-31',
  CPI: ['2026-12-10', '2027-01-13', '2027-02-11', '2027-03-10', '2027-04-13', '2027-05-12', '2027-06-10', '2027-07-14', '2027-08-11', '2027-09-14', '2027-10-14', '2027-11-10', '2027-12-10'],
  JOBS: ['2026-12-04', '2027-01-08', '2027-02-05', '2027-03-05', '2027-04-02', '2027-05-07', '2027-06-04', '2027-07-02', '2027-08-06', '2027-09-03', '2027-10-08', '2027-11-05', '2027-12-03'],
  PPI: ['2026-12-15', '2027-01-14', '2027-02-12', '2027-03-12', '2027-04-14', '2027-05-13', '2027-06-11', '2027-07-15', '2027-08-10', '2027-09-10', '2027-10-15', '2027-11-12', '2027-12-15'],
  FOMC: ['2026-12-09', '2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-10-27', '2027-11-17'],
  closed: ['2026-12-25', '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'],
});
/** Minutes: shown before and after the event, `hot` before and after it. */
export const EVENT = Object.freeze({ before: 30, after: 60, hotBefore: 15, hotAfter: 20 });
/** Each kind: New York's time, whether it is one of the strong ones, and how many minutes after it its second part begins (the FOMC's press conference). */
export const EVENT_KINDS = Object.freeze({
  CPI: { at: [8, 30], strong: true, then: 0 }, JOBS: { at: [8, 30], strong: true, then: 0 }, PPI: { at: [8, 30], strong: true, then: 0 }, FOMC: { at: [14, 0], strong: true, then: 30 }, NYSE: { at: [9, 30], strong: false, then: 0 },
});
const NY = 'America/New_York', MINUTE = 60_000, two = (x) => String(x).padStart(2, '0');

/** The events of the New York day that `now` is in: [{ name, t }]. (Every one is shown on its own New York day alone: all of them are between 08:00 and 15:30.) */
export function eventsOf(now) {
  const { y, m, d, wd } = zonedParts(now, NY), day = `${y}-${two(m)}-${two(d)}`;
  if (day < EVENT_DAYS.from || day > EVENT_DAYS.until) return [];
  const on = (name) => (name === 'NYSE' ? wd >= 1 && wd <= 5 && !EVENT_DAYS.closed.includes(day) : EVENT_DAYS[name].includes(day));
  return Object.entries(EVENT_KINDS).filter(([name]) => on(name)).map(([name, k]) => ({ name, t: zonedTime(y, m, d, ...k.at, NY) }));
}

/**
 * The event to show at `now`, of eventsOf's list: null: none is near, or
 * { name, strong, m: the whole minutes until it (counted up: 1 in its last minute), 0 in the minute it is, under 0: so many minutes ago; hot; left: the share of the minutes before, or after, that is left }.
 * New once a minute.
 */
export function eventAt(now, events = eventsOf(now)) {
  const near = events.map(({ name, t }) => {
    const { strong, then } = EVENT_KINDS[name], to = (t - now) / MINUTE, m = to > 0 ? Math.ceil(to) : 0 - Math.floor(-to), after = EVENT.after + then;
    return { gap: Math.abs(to), v: { name, strong, m, hot: strong && m <= EVENT.hotBefore && -m < EVENT.hotAfter + then, left: m > 0 ? m / EVENT.before : 1 + m / after }, on: m <= EVENT.before && -m < after };
  }).filter((e) => e.on);
  return near.sort((a, b) => b.v.strong - a.v.strong || a.gap - b.gap)[0]?.v ?? null;
}

/** The clock of a running page: the day's events are looked up once an hour. */
export class EventClock {
  constructor({ now = Date.now } = {}) { Object.assign(this, { now, hour: null, events: [] }); }

  /** live: the data is live. → eventAt's value, or null. */
  value({ live = false } = {}) {
    if (!live) return null;
    const now = this.now(), hour = Math.floor(now / 3_600_000);
    if (hour !== this.hour) Object.assign(this, { hour, events: eventsOf(now) });
    return eventAt(now, this.events);
  }
}
