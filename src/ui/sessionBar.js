import { SESSIONS, OVERLAP, sessionDay, sessionState, clockText, leftText } from '../session/tradingSessions.js';
import { icon } from './icons.js';

/*
 * The Trading Sessions bar at the top of each dashboard (where the "Current vs Open" card
 * was): the session open now, its start–end and the time left, its progress, the volatility
 * and the activity to expect, and a 24-hour timeline of the viewer's local day with the
 * Asian, London and New York sessions, the London–NY overlap and a "now" marker.
 * Clock only, no market data (src/session/tradingSessions.js). The day is worked out once
 * per local day; each draw changes only the text and widths that moved.
 *
 *  ● LIVE ⚡ London–NY Overlap  Max price movement             1h 21m left
 *  19:00 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━░░░░░░░░░░ 23:00     ▮▮▮▮ Highest
 *  Asian    ▓▓▓▓▓▓▓▓▓                          06:00–15:00  Low
 *  London            ▓▓▓▓▓▓▓▓▓▓▓[▓▓▓▓]         14:00–23:00  Med–High
 *  New York ▓▓▓                 [▓▓▓▓]▓▓▓▓▓▓   19:00–04:00  High
 *           00     06     12     18     24
 */

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };
const data = (node, key, value) => { if (node.dataset[key] !== value) node.dataset[key] = value; };
const style = (node, key, value) => { if (node.style[key] !== value) node.style[key] = value; };
const pctOf = (x) => `${(x * 100).toFixed(2)}%`;
/** The short volatility words in the lanes (the full word is in the head and the tooltip). */
const VOL_SHORT = { 'Medium–High': 'Med–High' };

export class SessionBar {
  /**
   * root: the section that holds the bar (built here).
   * viewTz: IANA zone to show the times in; undefined = the device's zone.
   */
  constructor(root, { viewTz } = {}) {
    this.root = root;
    this.viewTz = viewTz;
    this.day = null;
    this.span = '';
    this.#build();
  }

  #build() {
    const r = (this.refs = {});
    const head = el('div', 'ss-head');
    r.live = el('span', 'ss-live', 'LIVE');
    r.icon = el('span', 'ss-icon');
    r.name = el('b', 'ss-name', '—');
    r.act = el('span', 'ss-act');
    r.left = el('span', 'ss-left');
    head.append(r.live, r.icon, r.name, r.act, r.left);

    const prog = el('div', 'ss-prog');
    r.from = el('span', 'ss-time');
    const bar = el('div', 'ss-bar');
    r.fill = el('i');
    bar.append(r.fill);
    r.to = el('span', 'ss-time');
    r.heat = el('span', 'ss-heat');
    for (let i = 0; i < 4; i++) r.heat.append(el('i'));
    r.vol = el('em', 'ss-vol');
    r.heat.append(r.vol);
    prog.append(r.from, bar, r.to, r.heat);

    // the timeline: a grid of name | track | hours | volatility, one row per session, then the hours axis
    const grid = el('div', 'ss-day');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Today in your local time: the Asian, London and New York sessions');
    r.lanes = {};
    for (const s of SESSIONS) {
      const lane = el('div', 'ss-lane');
      lane.dataset.id = s.id;
      lane.dataset.live = '0';
      const track = el('div', 'ss-track');
      const hours = el('span', 'ss-hours');
      const vol = el('span', 'ss-lvol', VOL_SHORT[s.vol] ?? s.vol);
      vol.dataset.level = String(s.level);
      lane.append(el('span', 'ss-lname', s.name), track, hours, vol);
      grid.append(lane);
      r.lanes[s.id] = { lane, track, hours, info: s };
    }
    r.overlap = el('div', 'ss-ovl');
    r.nowLayer = el('div', 'ss-nowl');
    r.now = el('i', 'ss-now');
    r.nowLayer.append(r.now);
    r.axis = el('div', 'ss-axis');
    r.ovKey = el('span', 'ss-ovkey');
    grid.append(r.overlap, r.nowLayer, r.axis, r.ovKey);

    this.root.replaceChildren(head, prog, grid);
  }

  /** The local day's lanes, overlap bands and hour ticks: once a day. */
  #paintDay(day) {
    const r = this.refs;
    for (const lane of day.lanes) {
      const x = r.lanes[lane.id];
      x.track.replaceChildren(...lane.parts.map((p) => {
        const seg = el('i');
        seg.style.left = pctOf(p.x0);
        seg.style.width = pctOf(p.x1 - p.x0);
        return seg;
      }));
      set(x.hours, lane.hours);
      x.lane.title = `${x.info.name} (${x.info.city}): ${lane.hours} your time · volatility ${x.info.vol} · ${x.info.activity}`;
    }
    const ovTip = `${OVERLAP.name}: ${day.overlapHours} your time · volatility ${OVERLAP.vol} · ${OVERLAP.activity}`;
    r.overlap.replaceChildren(...day.overlaps.map((p) => {
      const band = el('i');
      band.style.left = pctOf(p.x0);
      band.style.width = pctOf(p.x1 - p.x0);
      band.title = ovTip;
      return band;
    }));
    set(r.ovKey, day.overlapHours ? `◆ Overlap ${day.overlapHours}` : '');
    r.ovKey.title = ovTip;
    r.axis.replaceChildren(...day.ticks.map((t) => {
      const tick = el('span', null, String(t.h).padStart(2, '0'));
      tick.style.left = pctOf(t.x);
      tick.dataset.edge = t.h === 0 ? 'start' : t.h === 24 ? 'end' : '';
      return tick;
    }));
  }

  /** Draw at instant `now` (ms). Cheap: the day is kept until it ends. */
  render(now) {
    if (!Number.isFinite(now)) return;
    if (!this.day || now < this.day.start || now >= this.day.end) {
      this.day = sessionDay(now, this.viewTz);
      this.#paintDay(this.day);
    }
    const st = sessionState(now, this.day.instances);
    this.state = st;
    const r = this.refs, info = st.info, live = st.kind === 'session' || st.kind === 'overlap';

    data(this.root, 'kind', st.kind);
    data(this.root, 'id', info.id);
    r.live.hidden = !live;
    if (r.icon.dataset.icon !== info.icon) { r.icon.innerHTML = icon(info.icon); r.icon.dataset.icon = info.icon; }
    set(r.name, info.name);
    set(r.act, info.activity);
    const nextName = st.next?.name ?? 'Asian';
    set(r.left, live ? `${leftText(st.left)} left` : `${nextName} opens in ${leftText(st.left)}`);

    // start and end of the period: only re-formatted when it changes
    const span = `${st.kind}|${st.start}|${st.end}`;
    if (span !== this.span) {
      this.span = span;
      const days = st.kind === 'weekend';
      set(r.from, clockText(st.start, this.viewTz, days));
      set(r.to, clockText(st.end, this.viewTz, days));
      this.root.title = live
        ? `${info.name}: ${r.from.textContent}–${r.to.textContent} your time · volatility ${info.vol} · ${info.activity}`
        : `${info.name}: no session open until ${nextName} at ${r.to.textContent} your time`;
    }
    style(r.fill, 'width', pctOf(st.progress));
    data(r.heat, 'level', String(info.level));
    set(r.vol, info.vol);
    r.heat.title = `Volatility: ${info.vol}`;

    for (const s of SESSIONS) data(r.lanes[s.id].lane, 'live', st.open[s.id] ? '1' : '0');
    data(r.overlap, 'live', st.kind === 'overlap' ? '1' : '0');
    style(r.now, 'left', pctOf(this.day.x(now)));
  }
}
