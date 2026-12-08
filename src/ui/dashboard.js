import { sectionsFor, barRatio, futuresRows, windowText } from './cards.js';
import { timeframe } from '../config.js';
import { futuresWanted } from '../data/futures.js';
import { segmentMinutes } from '../analyzers/volume.js';
import { icon } from './icons.js';
import { signed, usd, pct, btc, duration, hhmm, tone, NA } from './format.js';
import { sectionBias } from '../engine/sectionBias.js';
import { MasterMeter } from './masterMeter.js'; // MASTER METER

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};
const set = (node, text) => { if (node.textContent !== text) node.textContent = text; };

/**
 * One dashboard = one timeframe (H8, H4, H1 or M15). Four of them run side by side.
 *  root   the timeframe's dashboard body (cloned from the template in index.html)
 *  mini   its price line in the title bar (price, change, timer)
 *  chrome shared title-bar nodes (connection state, latency), written only while active
 *  market its TimeframeEngine
 * Only the active dashboard draws its cards; every dashboard keeps its price line and
 * Master Meter up to date, so the phone's floating window shows all four.
 * Under the meter: the Levels list (every level by price, with its distance in dollars).
 * In each section: the cards, then a folded "Details" part (cards that repeat another
 * card's number in another form). Under Order Flow: the optional Binance Futures cards.
 *  feed   the shared MarketDataManager (Futures switch and data), optional
 */
/** Levels shown above and below the price. */
const LEVELS_EACH_SIDE = 8;
const KIND_TEXT = { candle: 'candle', prev: 'prev', swing: 'swing', day: 'day', session: 'session', htf: 'larger TF' };
const SUMMARY_TIP = 'Bull / Bear of ALL this section\'s factors and gates. The meter\'s row for this section uses only its '
  + 'meter factors and is pulled toward even while data is missing, so the two can differ.';
export class Dashboard {
  constructor(root, { market, tf = null, mini = null, chrome = null, active = true, feed = null }) {
    this.tf = timeframe(tf ?? market?.tf);
    this.feedRef = feed;
    this.prefix = `${this.tf.id.toLowerCase()}-`;
    this.root = root;
    this.mini = mini;
    this.market = market;
    this.active = active;
    this.refs = {};
    this.cards = [];
    this.summaries = [];
    this.snap = null; // last snapshot drawn, for the phone's floating window
    this.feed = { state: 'Connecting', stateTone: 'bear', live: false };
    for (const scope of [chrome, mini, root]) {
      scope?.querySelectorAll('[data-ref]').forEach((n) => { this.refs[n.dataset.ref] = n; });
    }
    this.#buildLevels();
    this.#buildSections();
    this.master = new MasterMeter(this.refs.masterFull, { tf: this.tf, idPrefix: this.prefix }); // MASTER METER
    this.#bind();
  }

  /** The Levels list: a section of its own under the meter, folded like the others. */
  #buildLevels() {
    if (!this.refs.sections) return;
    const box = el('section', 'section levels-list');
    box.id = `${this.prefix}sec-levels-list`;
    const body = el('div', 'section-body');
    body.id = `${this.prefix}body-levels-list`;
    const head = el('div', 'summary');
    const title = el('h2');
    const toggle = el('button', 'section-toggle');
    toggle.type = 'button';
    toggle.dataset.toggle = body.id;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-controls', body.id);
    toggle.append(el('span', 'title-text', 'Levels'), el('i'));
    title.append(toggle);
    head.append(title, el('p', 'levels-note', 'Every level by price, with its distance from the price now. Shown only: none moves the meter.'));
    this.refs.levelRows = el('tbody');
    const table = el('table', 'level-table');
    table.append(this.refs.levelRows);
    body.append(table);
    box.append(head, body);
    this.refs.sections.before(box);
    this.levelsKey = '';
  }

  /** Shows or hides this dashboard; the active one also owns the shared title-bar texts. */
  setActive(on) {
    this.active = on;
    this.root.hidden = !on;
    this.mini?.classList.toggle('active', on);
    if (on) this.render();
  }

  #buildSections() {
    for (const section of sectionsFor(this.tf)) {
      const box = el('section', 'section');
      box.id = `${this.prefix}sec-${section.id}`;
      // everything below the header goes in `body`, which the title toggle hides
      const body = el('div', 'section-body');
      body.id = `${this.prefix}body-${section.id}`;
      box.append(this.#buildHeader(section, body.id), body);
      body.append(this.#grid(section.rows.filter((r) => !r.detail)));
      const details = section.rows.filter((r) => r.detail);
      if (details.length) {
        const fold = el('details', 'details');
        const n = details.flat().length;
        fold.append(el('summary', null, `Details · ${n} card${n === 1 ? '' : 's'} (the same numbers in another form)`), this.#grid(details));
        body.append(fold);
      }
      if (section.id === 'flow') this.#buildFutures(body);
      if (section.id === 'volume') {
        body.append(el('h3', null, `Volume across the candle (${segmentMinutes(this.tf.sec / 60)}-minute blocks · green = taker buy)`));
        this.refs.segments = el('div', 'segments');
        body.append(this.refs.segments);
        body.append(el('h3', null, 'Heaviest price levels'));
        this.refs.levels = el('div', 'levels');
        body.append(this.refs.levels);
      }
      this.refs.sections.append(box);
    }
  }

  /** A grid of card rows. A pair left alone before a full-width row also takes the full width, so wide layouts have no holes. */
  #grid(rows) {
    const grid = el('div', 'grid');
    let run = [];
    const closeRun = () => { if (run.length % 2) run[run.length - 1].classList.add('wide'); run = []; };
    for (const defs of rows) {
      const row = el('div', defs.length === 1 ? 'row full' : 'row');
      if (defs.length === 1) closeRun(); else run.push(row);
      defs.forEach((def, i) => row.append(this.#buildCard(def, defs[1 - i])));
      grid.append(row);
    }
    closeRun();
    return grid;
  }

  /** Binance Futures under Order Flow: a switch (off by default) and its cards. Shown only. */
  #buildFutures(body) {
    const head = el('h3', 'subhead futures-head', 'Binance Futures (perp) · shown only, not in the total');
    const label = el('label', 'futures-switch');
    const box = el('input');
    box.type = 'checkbox';
    box.checked = futuresWanted();
    box.dataset.futures = '';
    label.append(box, el('span', null, 'On (a second connection: more battery and data)'));
    head.append(label);
    body.append(head, this.#grid(futuresRows(windowText(this.tf))));
    this.refs.futuresBox = box;
  }

  /** Title with open/close triangle, divider, and the Bull/Bear summary line. */
  #buildHeader(section, bodyId) {
    const head = el('div', 'summary');
    const title = el('h2');
    const toggle = el('button', 'section-toggle');
    toggle.type = 'button';
    toggle.dataset.toggle = bodyId;
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-controls', bodyId);
    toggle.append(el('span', 'title-text', section.title), el('i'));
    title.append(toggle);

    // the header's Bull / Bear: every factor of the section (its tooltip says how the meter's row differs)
    const line = el('div', 'summary-line');
    line.title = SUMMARY_TIP;
    line.append(el('span', 'summary-total', 'Total:'));
    const side = (key, label) => {
      const part = el('div', `summary-side ${key}`);
      const meter = el('div', 'summary-meter');
      const fill = el('i');
      const value = el('b', null, NA);
      fill.style.setProperty('--p', '0');
      meter.append(fill, value);
      part.append(el('span', null, `${label}:`), meter);
      line.append(part);
      return { fill, value };
    };
    this.summaries.push({ id: section.id, bull: side('bull', 'Bull'), bear: side('bear', 'Bear') });
    head.append(title, line);
    return head;
  }

  #renderSummary(item, s) {
    const bias = sectionBias(item.id, s);
    for (const key of ['bull', 'bear']) {
      const { fill, value } = item[key];
      set(value, bias ? `${bias[key]}%` : NA);
      const p = String(bias ? bias[key] / 100 : 0);
      if (fill.style.getPropertyValue('--p') !== p) fill.style.setProperty('--p', p);
    }
  }

  #buildCard(def, partner) {
    const node = el('div', `card${def.kind ? ` is-${def.kind}` : ''}`);
    node.dataset.tone = 'na';
    const face = el('div', 'face');
    const box = el('span', 'icon');
    box.innerHTML = icon(def.icon); // static markup from icons.js
    const subRow = el('small', 'sub');
    if (def.subIcon) {
      const mark = el('span', 'sub-icon');
      mark.innerHTML = icon(def.subIcon);
      subRow.append(mark);
    }
    const sub = el('span');
    subRow.append(sub);
    const value = el('b', 'value', NA);
    face.append(box, el('i', 'divider'), el('span', 'name', def.label), value, subRow);
    let fill = null;
    if (def.bar) {
      const track = el('span', 'meter');
      fill = el('i');
      track.append(fill);
      face.append(track);
    }
    node.append(face);
    this.cards.push({ def, partner, node, value, sub, fill });
    return node;
  }

  #renderCard(c, s) {
    const [value, kind, sub] = c.def.get(s);
    set(c.value, value);
    set(c.sub, sub ?? '');
    const state = value === NA ? 'na' : kind;
    if (c.node.dataset.tone !== state) c.node.dataset.tone = state;
    // lets CSS shrink long numbers instead of wrapping or clipping them
    const chars = String(Math.max(5, value.length));
    if (c.node.dataset.chars !== chars) {
      c.node.dataset.chars = chars;
      c.node.style.setProperty('--chars', chars);
    }
    if (c.fill) {
      const ratio = value === NA ? null : barRatio(c.def, c.partner, s);
      const width = `${((ratio ?? 0) * 100).toFixed(1)}%`;
      if (c.fill.style.width !== width) c.fill.style.width = width;
    }
  }

  #bind() {
    this.root.addEventListener('change', (e) => {
      if (e.target.matches?.('[data-futures]')) this.feedRef?.setFutures(e.target.checked);
    });
    this.root.addEventListener('click', (e) => {
      const jump = e.target.closest('[data-jump]');
      if (jump) this.root.querySelector(`#${this.prefix}sec-${jump.dataset.jump}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // the whole title line opens and closes the section
      const toggle = e.target.closest('h2')?.querySelector('[data-toggle]');
      if (toggle) {
        const open = toggle.getAttribute('aria-expanded') !== 'true';
        toggle.setAttribute('aria-expanded', String(open));
        this.root.querySelector(`#${toggle.dataset.toggle}`).hidden = !open;
      }
    });
  }

  render() {
    const { market, refs } = this;
    const { status, session } = market;
    const stale = market.isStale();

    let state = 'Live', stateTone = 'bull';
    if (status.connection !== 'live') { state = status.connection === 'offline' ? 'Offline' : 'Connecting'; stateTone = 'bear'; }
    else if (!status.synced) { state = 'Syncing'; stateTone = 'warn'; }
    else if (stale) { state = 'Stale'; stateTone = 'warn'; }
    this.feed = { state, stateTone, live: state === 'Live' };
    if (this.active && refs.state) {
      set(refs.state, state);
      refs.state.dataset.tone = stateTone;
      set(refs.latency, status.latency == null || stale ? '— ms' : `${status.latency} ms`);
    }

    let warning = '';
    if (status.connection === 'offline') warning = 'Data source disconnected. Reconnecting… values below are frozen.';
    else if (status.error) warning = `Sync problem: ${status.error}. Retrying…`;
    else if (session && !status.synced) warning = 'Rebuilding the candle from exchange data…';
    else if (session && stale) warning = 'No new trades for several seconds. Data may be stale.';
    else if (session && session.bars && session.bars < (session.lastBarT - session.openTime) / 1000 - 5) {
      warning = 'Some seconds are missing from this candle. Metrics may be incomplete.';
    }
    set(refs.warning, warning);
    refs.warning.hidden = !warning;
    this.root.classList.toggle('is-stale', stale || !status.synced);
    this.mini?.classList.toggle('is-stale', stale || !status.synced);
    // small ⚠ beside the price when the data is not live
    refs.miniWarn.hidden = !(stale || !status.synced);

    if (!session) { this.snap = null; return; }

    const live = status.synced && !stale ? market.price : null;
    const s = session.snapshot(live);
    this.snap = s;
    const len = this.tf.sec;
    const elapsed = Math.min(len, Math.max(0, (market.now() - s.openTime) / 1000));

    set(refs.price, usd(s.current));
    // price line: price coloured by side of the open, plus the change from the open
    const sideTone = tone(s.current - s.open);
    refs.price.dataset.tone = sideTone;
    set(refs.miniChange, `${signed(s.current - s.open, 0)} (${signed(s.percent.change, 2, '%')})`);
    refs.miniChange.dataset.tone = sideTone;
    
    set(refs.change, `${signed(s.current - s.open)} (${signed(s.percent.change, 3, '%')})`);
    refs.change.dataset.tone = tone(s.current - s.open);
    // the side Binance Up/Down would settle now: UP = above the open, DOWN = below
    set(refs.direction, s.current > s.open ? 'UP' : s.current < s.open ? 'DOWN' : 'EVEN');
    refs.direction.dataset.tone = s.current === s.open ? 'warn' : tone(s.current - s.open);
    set(refs.open, usd(s.open));
    set(refs.high, usd(s.high));
    set(refs.low, usd(s.low));
    set(refs.timer, duration(len - elapsed));
    set(refs.progress, pct((elapsed / len) * 100));
    refs.bar.style.width = `${(elapsed / len) * 100}%`;
    set(refs.window, `${hhmm(s.openTime)} – ${hhmm(s.closeTime + 1)}`);

    this.master.render(s); // MASTER METER
    if (!this.active) return; // hidden dashboard: only its price line and meter are kept live

    // the perp flow of this candle, for the Futures cards (never in a total)
    const fut = this.feedRef?.futures;
    s.futures = fut ? fut.window(s.openTime, market.now(), this.tf.windows.long) : { on: false };
    if (this.refs.futuresBox && this.refs.futuresBox.checked !== Boolean(fut?.on)) this.refs.futuresBox.checked = Boolean(fut?.on);
    for (const c of this.cards) this.#renderCard(c, s);
    for (const item of this.summaries) this.#renderSummary(item, s);
    this.#renderVolume(s);
    this.#renderLevels(s);
  }

  /** Levels above and below the price (at most LEVELS_EACH_SIDE each), the price row between. */
  #renderLevels(s) {
    const rows = this.refs.levelRows;
    if (!rows) return;
    const all = this.market.levels?.(s) ?? [];
    const above = all.filter((l) => l.price > s.current).slice(-LEVELS_EACH_SIDE);
    const below = all.filter((l) => l.price <= s.current).slice(0, LEVELS_EACH_SIDE);
    const key = JSON.stringify([above, below, Math.round(s.current)]);
    if (key === this.levelsKey) return;
    this.levelsKey = key;
    const tr = (cls, cells) => {
      const row = el('tr', cls);
      for (const [c, text] of cells) row.append(el('td', c, text));
      return row;
    };
    const line = (l, cls) => tr(cls, [['p', usd(l.price, 0)], ['n', l.label], ['k', KIND_TEXT[l.kind] ?? ''],
      ['d', `${l.dist > 0 ? '+' : l.dist < 0 ? '−' : ''}$${Math.abs(Math.round(l.dist)).toLocaleString('en-US')}`]]);
    rows.replaceChildren(
      ...above.map((l) => line(l, `up${l.nearest ? ' nearest' : ''}`)),
      tr('now', [['p', usd(s.current, 0)], ['n', 'Price now'], ['k', ''], ['d', '—']]),
      ...below.map((l) => line(l, `dn${l.nearest ? ' nearest' : ''}`)),
    );
    if (!all.length) rows.append(tr('empty', [['n', 'No levels yet'], ['p', ''], ['k', ''], ['d', '']]));
  }



  /**
   * What the phone's floating window shows for this timeframe (src/ui/pipModel.js): the
   * Master Meter model, the change from the open, time left and whether the data is live.
   * Time left is worked out now, so the countdown keeps moving between renders.
   */
  pipInfo() {
    const s = this.snap, len = this.tf.sec;
    const now = this.market?.now?.() ?? Date.now();
    const elapsed = s ? Math.min(len, Math.max(0, (now - s.openTime) / 1000)) : null;
    return {
      id: this.tf.id,
      label: this.tf.label,
      model: this.master.model,
      snap: s ? { open: s.open, current: s.current, changePct: s.percent?.change ?? null, regime: s.volatility?.regime ?? null } : null,
      remainingSec: s ? len - elapsed : null,
      progress: s ? elapsed / len : null,
      ...this.feed,
    };
  }

  #renderVolume(s) {
    const v = s.volume;
    const max = Math.max(...v.segments.map((x) => x.v), 0);
    const m = segmentMinutes(this.tf.sec / 60);
    this.refs.segments.replaceChildren(...v.segments.map((x, i) => {
      const col = el('div', 'seg');
      col.title = `${i * m}–${i * m + m} min: ${btc(x.v)} (buy ${btc(x.bv)})`;
      const bar = el('i');
      bar.style.height = max ? `${(x.v / max) * 100}%` : '0';
      const buy = el('em');
      buy.style.height = x.v ? `${(x.bv / x.v) * 100}%` : '0';
      bar.append(buy);
      col.append(bar);
      return col;
    }));
    const top = Math.max(...v.topLevels.map((x) => x.v), 0);
    this.refs.levels.replaceChildren(...[...v.topLevels].sort((a, b) => b.price - a.price).map((x) => {
      const row = el('div', 'level');
      const track = el('div', 'track');
      const fill = el('i');
      fill.style.width = `${(x.v / top) * 100}%`;
      fill.dataset.tone = tone(x.bv * 2 - x.v);
      track.append(fill);
      row.append(el('span', null, usd(x.price, 0)), track, el('b', null, btc(x.v)));
      return row;
    }));
  }
}
