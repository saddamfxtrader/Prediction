/*
 * The Event Risk Clock's rule (a draft for the mockups): which event to show at a moment. Only the kinds that passed the test (PLAN.md): CPI, the jobs report, PPI and the FOMC's decision (strong), and New York's stock market opening (its lesser).
 * From 30 minutes before until 60 minutes after (the median of the five is under 1.25 times the usual there: data/around.json); the FOMC until 90, 60 after its press conference, which passed too. `hot`: from 15 minutes before (from there the Expected
 * Move's 15 minutes hold the event) until 20 minutes after it, or after the press conference (over 2 times the usual); a lesser one never is. One at a time: a strong one before a lesser one, then the nearer one.
 */
import fs from 'node:fs';
const E = JSON.parse(fs.readFileSync(new URL('../data/events.json', import.meta.url))), M = 6e4; export const SHOWN = { before: 30, after: 60 }, HOT = { before: 15, after: 20 }, TALK = 30, STRONG = { cpi: 'CPI', jobs: 'JOBS', ppi: 'PPI', fomc: 'FOMC' };
const LIST = Object.keys(STRONG).flatMap((k) => E[k].map((t) => ({ name: STRONG[k], t: Date.parse(t), strong: true, talk: k === 'fomc' ? TALK : 0 })));
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', weekday: 'short' }), opens = (t) => { const p = Object.fromEntries(NY.formatToParts(t).map((x) => [x.type, x.value])); return p.hour === '09' && p.minute === '30' && !['Sat', 'Sun'].includes(p.weekday); };
/** → { name, strong, m: whole minutes to it (over 0: still to come, counted up; 0 and under: so many minutes ago), hot, left: the share of the time before (or after) that is left } or null. */
export function eventAt(now) {
  const L = LIST.filter((e) => now >= e.t - SHOWN.before * M && now < e.t + (SHOWN.after + e.talk) * M); for (let t = Math.floor((now - SHOWN.after * M) / (30 * M)) * 30 * M; t <= now + SHOWN.before * M; t += 30 * M) if (opens(t) && now >= t - SHOWN.before * M && now < t + SHOWN.after * M) L.push({ name: 'NYSE', t, strong: false, talk: 0 });
  const e = L.sort((a, b) => b.strong - a.strong || Math.abs(a.t - now) - Math.abs(b.t - now))[0]; if (!e) return null;
  const to = (e.t - now) / M, after = SHOWN.after + e.talk; return { name: e.name, strong: e.strong, m: to > 0 ? Math.ceil(to) : -Math.floor(-to), hot: e.strong && to <= HOT.before && -to < HOT.after + e.talk, left: +(to > 0 ? to / SHOWN.before : 1 + to / after).toFixed(3) };
}
