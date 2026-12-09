/*
 * The three forex trading sessions, by the clock: no market data in here.
 *
 * Each session is defined in ITS OWN city's local time (the usual market convention) and
 * turned into real instants with the IANA time-zone database through Intl, so summer time
 * (DST) in Tokyo, London and New York is followed by itself, with no fixed UTC hours:
 *   Asian (Tokyo)  09:00–18:00 Asia/Tokyo        volatility Low          calm, range-bound
 *   London         08:00–17:00 Europe/London     volatility Medium–High  breakouts, trend start
 *   New York       08:00–17:00 America/New_York  volatility High         strong moves
 *   London–NY overlap: London and New York both open; volatility Highest, the most movement.
 * Sessions open Monday to Friday, by the session city's own date. The trading week runs from
 * the Monday Asian open to the Friday New York close; between them is the weekend (low
 * liquidity: BTC still trades, the big desks do not). On a weekday, a time with no session
 * open is "off-session" (quiet).
 * Times are shown in the viewer's own time zone (viewTz: an IANA name, undefined = the
 * device's zone), on a 24-hour local-day axis, like the candle times elsewhere.
 */

const HOUR = 3_600_000, DAY = 24 * HOUR;

/** level: 1 Low … 4 Highest, for the heat bars and their colour. */
export const SESSIONS = Object.freeze([
  { id: 'asia', name: 'Asian', short: 'Asia', city: 'Tokyo', tz: 'Asia/Tokyo', open: [9, 0], close: [18, 0],
    vol: 'Low', level: 1, activity: 'Calm, range-bound', icon: 'wave' },
  { id: 'london', name: 'London', short: 'London', city: 'London', tz: 'Europe/London', open: [8, 0], close: [17, 0],
    vol: 'Medium–High', level: 2, activity: 'Breakouts, trend start', icon: 'breakUp' },
  { id: 'ny', name: 'New York', short: 'NY', city: 'New York', tz: 'America/New_York', open: [8, 0], close: [17, 0],
    vol: 'High', level: 3, activity: 'Strong moves', icon: 'bolt' },
]);
/** Both London and New York open. */
export const OVERLAP = Object.freeze({ id: 'overlap', name: 'London–NY Overlap', short: 'Overlap', of: ['london', 'ny'],
  vol: 'Highest', level: 4, activity: 'Max price movement', icon: 'flame' });
/** No session open on a weekday, and the weekend. */
export const QUIET = Object.freeze({ id: 'off', name: 'Off-session / Quiet', short: 'Off', vol: 'Low', level: 1, activity: '', icon: 'moon' });
export const WEEKEND = Object.freeze({ id: 'weekend', name: 'Weekend – low liquidity', short: 'Weekend', vol: 'Low', level: 1, activity: '', icon: 'calendar' });

const BY_ID = Object.fromEntries(SESSIONS.map((s) => [s.id, s]));

// ---------- time zones through Intl (one formatter per zone, they are slow to make) ----------
const FORMATS = new Map();
const formatter = (tz) => {
  const key = tz ?? '';
  let f = FORMATS.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    FORMATS.set(key, f);
  }
  return f;
};

/** The wall clock in a zone at instant t: { y, m (1–12), d, h, mi, s, wd (0 Sun … 6 Sat) }. */
export function zonedParts(t, tz) {
  const p = {};
  for (const { type, value } of formatter(tz).formatToParts(new Date(t))) p[type] = Number(value);
  const h = p.hour === 24 ? 0 : p.hour;
  return { y: p.year, m: p.month, d: p.day, h, mi: p.minute, s: p.second, wd: new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay() };
}

/** How far the zone's wall clock is ahead of UTC at instant t, in ms. */
const offsetAt = (t, tz) => {
  const p = zonedParts(t, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(t / 1000) * 1000;
};

/**
 * The instant when the wall clock in `tz` reads y-m-d h:mi (m 1–12; d may run past the month).
 * Two passes settle the offset across a DST change; a time that does not exist (the hour
 * skipped in spring) comes out an hour later, as clocks do.
 */
export function zonedTime(y, m, d, h, mi, tz) {
  const wall = Date.UTC(y, m - 1, d, h, mi);
  let t = wall - offsetAt(wall, tz);
  t = wall - offsetAt(t, tz);
  return t;
}

/** The session instances that meet [from, to): { id, start, end, wd (session city's weekday) }, by start. */
export function sessionInstances(from, to) {
  const out = [];
  for (const s of SESSIONS) {
    // walk the session city's calendar days that can meet the range
    const first = zonedParts(from - DAY, s.tz);
    for (let i = 0; ; i++) {
      const start = zonedTime(first.y, first.m, first.d + i, s.open[0], s.open[1], s.tz);
      if (start >= to) break;
      const end = zonedTime(first.y, first.m, first.d + i, s.close[0], s.close[1], s.tz);
      const wd = new Date(Date.UTC(first.y, first.m - 1, first.d + i)).getUTCDay();
      if (wd >= 1 && wd <= 5 && end > from) out.push({ id: s.id, start, end, wd });
    }
  }
  return out.sort((a, b) => a.start - b.start || a.end - b.end);
}

/** London–New York overlaps among the instances: the time both are open. */
export function overlapInstances(instances) {
  const out = [];
  const ny = instances.filter((x) => x.id === 'ny');
  for (const l of instances.filter((x) => x.id === 'london')) {
    for (const n of ny) {
      const start = Math.max(l.start, n.start), end = Math.min(l.end, n.end);
      if (end > start) out.push({ id: OVERLAP.id, start, end, wd: n.wd });
    }
  }
  return out;
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/**
 * "HH:MM", 24-hour, in the viewer's zone (Latin digits in every locale, like the candle times);
 * "Sat 04:00" with withDay (the weekend runs over several days).
 */
export function clockText(t, viewTz, withDay = false) {
  const p = zonedParts(t, viewTz);
  const hm = `${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`;
  return withDay ? `${WEEKDAY[p.wd]} ${hm}` : hm;
}

/** Time left, short: "2d 4h", "1h 05m", "12m 30s", "45s". */
export function leftText(ms) {
  if (!Number.isFinite(ms)) return '';
  const s = Math.max(0, Math.floor(ms / 1000));
  const two = (x) => String(x).padStart(2, '0');
  if (s >= 86_400) return `${Math.floor(s / 86_400)}d ${Math.floor((s % 86_400) / 3600)}h`;
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${two(Math.floor((s % 3600) / 60))}m`;
  if (s >= 60) return `${Math.floor(s / 60)}m ${two(s % 60)}s`;
  return `${s}s`;
}

/**
 * The state at instant `now`, from the instances around it (sessionInstances over at least
 * the week around now; passed in so a caller can keep them for a day).
 *  kind     'overlap' | 'session' | 'off' | 'weekend'
 *  info     OVERLAP, the session (SESSIONS entry), QUIET or WEEKEND: name, vol, level, activity, icon
 *  start / end   the current period: the overlap, the session, or the quiet gap between sessions
 *  progress 0–1 through it; left: ms to its end
 *  open     { asia, london, ny }: which sessions are open now
 *  next     the next session to open { id, name, start } (when none is open: what ends the gap)
 * With two sessions open and no overlap (Asian and London, for an hour or two) the busier one
 * leads (London); both show as open.
 */
export function sessionState(now, instances = sessionInstances(now - 4 * DAY, now + 4 * DAY)) {
  const live = instances.filter((x) => x.start <= now && now < x.end);
  const open = Object.fromEntries(SESSIONS.map((s) => [s.id, live.some((x) => x.id === s.id)]));
  const upcoming = instances.filter((x) => x.start > now);
  const nx = upcoming[0] ?? null;
  const next = nx ? { id: nx.id, name: BY_ID[nx.id].name, start: nx.start } : null;
  const period = (kind, info, start, end) => ({
    kind, info, start, end, open, next,
    progress: Math.min(1, Math.max(0, (now - start) / (end - start))),
    left: Math.max(0, end - now),
  });
  const ov = overlapInstances(live).find((x) => x.start <= now && now < x.end);
  if (ov) return period('overlap', OVERLAP, ov.start, ov.end);
  if (live.length) {
    const lead = live.reduce((a, b) => (BY_ID[b.id].level > BY_ID[a.id].level ? b : a));
    return period('session', BY_ID[lead.id], lead.start, lead.end);
  }
  // no session open: the gap since the last close, up to the next open
  const prev = instances.filter((x) => x.end <= now).reduce((a, b) => (!a || b.end > a.end ? b : a), null);
  const from = prev?.end ?? now, to = nx?.start ?? now + HOUR;
  const weekend = prev?.wd === 5 && nx?.wd === 1;
  return period(weekend ? 'weekend' : 'off', weekend ? WEEKEND : QUIET, from, Math.max(to, from + 1));
}

/**
 * The viewer's local day around `now` as a 24-hour axis: { start, end, key, ticks, lanes,
 * overlaps, overlapHours, instances, x }. x positions are 0–1 along the day (a DST day is 23 or 25 hours long:
 * the ticks fall where the clock reads 00, 06, 12, 18). lanes: one per session, its parts that
 * day ({ x0, x1 }) and its hours today as "HH:MM–HH:MM" (the next or current instance).
 * overlaps: the London–NY overlap(s) that day, overlapHours: its hours (the next or current).
 * instances: the days around this one, for sessionState() until the day ends; x(t): 0–1.
 */
export function sessionDay(now, viewTz) {
  const p = zonedParts(now, viewTz);
  const start = zonedTime(p.y, p.m, p.d, 0, 0, viewTz);
  const end = zonedTime(p.y, p.m, p.d + 1, 0, 0, viewTz);
  const span = end - start;
  const x = (t) => Math.min(1, Math.max(0, (t - start) / span));
  const instances = sessionInstances(start - 4 * DAY, end + 4 * DAY);
  const inDay = instances.filter((i) => i.end > start && i.start < end);
  const ticks = [0, 6, 12, 18, 24].map((h) => ({ h, x: h === 24 ? 1 : x(zonedTime(p.y, p.m, p.d, h, 0, viewTz)) }));
  const lanes = SESSIONS.map((s) => {
    const shown = instances.find((i) => i.id === s.id && i.end > now) ?? null;
    return {
      id: s.id,
      parts: inDay.filter((i) => i.id === s.id).map((i) => ({ x0: x(i.start), x1: x(i.end) })),
      hours: shown ? `${clockText(shown.start, viewTz)}–${clockText(shown.end, viewTz)}` : '',
    };
  });
  const overlaps = overlapInstances(inDay).filter((o) => o.end > start && o.start < end).map((o) => ({ x0: x(o.start), x1: x(o.end) }));
  const ov = overlapInstances(instances).find((o) => o.end > now) ?? null;
  const overlapHours = ov ? `${clockText(ov.start, viewTz)}–${clockText(ov.end, viewTz)}` : '';
  return { start, end, key: `${p.y}-${p.m}-${p.d}`, ticks, lanes, overlaps, overlapHours, instances, x };
}
